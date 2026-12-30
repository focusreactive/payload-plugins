import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import type { FlattenedBlock, FlattenedField, Payload } from "payload";

import type { CollectionABConfig } from "../types/config";
import { getNestedValue } from "../utils/getNestedValue";
import { setNestedValue } from "../utils/setNestedValue";

type Doc = Record<string, unknown>;
type RowId = (original: unknown) => unknown;

interface Shape {
  payload: Payload;
  locale?: string;
  rowId: RowId;
  /** Leaves a value that was never stored undefined, so that a default can still fill it. */
  keepUnset?: boolean;
}

export const isDoc = (value: unknown): value is Doc =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isLocalized = (field: FlattenedField, payload: Payload) =>
  Boolean(payload.config.localization && "localized" in field && field.localized);

const localeCodesOf = ({ config: { localization } }: Payload): readonly string[] =>
  localization ? localization.localeCodes : [];

export const blockOf = (
  field: Extract<FlattenedField, { type: "blocks" }>,
  row: Doc,
  payload: Payload
): FlattenedBlock | undefined =>
  (field.blockReferences ?? field.blocks).find(
    (block): block is FlattenedBlock => typeof block !== "string" && block.slug === row.blockType
  ) ?? payload.blocks[row.blockType as keyof typeof payload.blocks];

export const fieldAt = (fields: readonly FlattenedField[], path: string): FlattenedField => {
  const [name, ...rest] = path.split(".");
  const field = fields.find((candidate) => candidate.name === name) as FlattenedField;
  return rest.length > 0 && "flattenedFields" in field
    ? fieldAt(field.flattenedFields, rest.join("."))
    : field;
};

/** The field and what the plugin copies along with it: Payload stores the time zone of a date in a field of its own. */
const storedPathsOf = (fields: readonly FlattenedField[], path: string): string[] => {
  const field = fieldAt(fields, path);
  return field.type === "date" && field.timezone ? [path, `${path}_tz`] : [path];
};

/** What the plugin copies from the original of a variant. */
export const inheritedPathsOf = (
  { inheritedFields = {} }: Pick<CollectionABConfig, "inheritedFields">,
  fields: readonly FlattenedField[]
) => Object.keys(inheritedFields).flatMap((path) => storedPathsOf(fields, path));

export const withInherited = (
  variant: Doc,
  original: Doc,
  abConfig: Pick<CollectionABConfig, "inheritedFields">,
  fields: readonly FlattenedField[]
) =>
  inheritedPathsOf(abConfig, fields).reduce(
    (doc, path) => setNestedValue(doc, path, getNestedValue(original, path)),
    variant
  );

export const isStored = (field: FlattenedField) =>
  field.type !== "join" && !("virtual" in field && field.virtual);

export const shapeValue = (
  field: FlattenedField,
  value: unknown,
  shape: Shape,
  parentIsLocalized = false
): unknown => {
  const hasRows = field.type === "array" || field.type === "blocks";
  if (!parentIsLocalized && isLocalized(field, shape.payload)) {
    const byLocale = isDoc(value) ? value : {};
    // A read leaves out the locales without rows.
    const codes = hasRows ? localeCodesOf(shape.payload) : Object.keys(byLocale);
    return shape.locale
      ? shapeValue(field, byLocale[shape.locale], shape, true)
      : Object.fromEntries(
          codes.map((code) => [code, shapeValue(field, byLocale[code], shape, true)])
        );
  }
  const shapeChildren = (doc: Doc, fields: readonly FlattenedField[]): Doc => {
    const notStored = new Set(fields.filter((child) => !isStored(child)).map(({ name }) => name));
    return {
      ...Object.fromEntries(Object.entries(doc).filter(([name]) => !notStored.has(name))),
      ...Object.fromEntries(
        fields
          .filter(isStored)
          .map((child) => [
            child.name,
            shapeValue(child, doc[child.name], shape, parentIsLocalized),
          ])
      ),
    };
  };
  const shapeRow = (row: Doc, fields: readonly FlattenedField[]) => {
    const { id: _id, ...shaped } = shapeChildren(row, fields);
    const id = shape.rowId(row.id);
    return id === undefined ? shaped : { ...shaped, id };
  };
  if (field.type === "group" || field.type === "tab") {
    return shapeChildren(isDoc(value) ? value : {}, field.flattenedFields);
  }
  // An empty list, not null: Payload leaves the rows of a localized array in place for null.
  if (hasRows && !Array.isArray(value)) return [];
  if (field.type === "array") {
    return (value as Doc[]).map((row) => shapeRow(row, field.flattenedFields));
  }
  if (field.type === "blocks") {
    return (value as Doc[]).map((row) =>
      shapeRow(row, blockOf(field, row, shape.payload)?.flattenedFields ?? [])
    );
  }
  return shape.keepUnset ? value : (value ?? null);
};

const withoutUnsetValues = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.length > 0 ? value.map(withoutUnsetValues) : undefined;
  if (!isDoc(value) || value instanceof Date) return value ?? undefined;
  const entries = Object.entries(value)
    .map(([key, entry]) => [key, withoutUnsetValues(entry)] as const)
    .filter(([, entry]) => entry !== undefined);
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
};

export const isSameValue = (
  field: FlattenedField,
  first: unknown,
  second: unknown,
  shape: Omit<Shape, "rowId">
) => {
  if (field.type === "json") return isDeepStrictEqual(first ?? null, second ?? null);
  const comparable = (value: unknown) =>
    withoutUnsetValues(shapeValue(field, value, { ...shape, rowId: () => undefined }));
  return isDeepStrictEqual(comparable(first), comparable(second));
};

export const newIdPerOriginalRow = (): RowId => {
  const ids = new Map<unknown, string>();
  return (original) => {
    if (typeof original !== "string") return undefined;
    const id = ids.get(original) ?? randomBytes(12).toString("hex");
    ids.set(original, id);
    return id;
  };
};
