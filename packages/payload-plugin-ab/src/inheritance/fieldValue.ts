import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import type { FlattenedBlock, FlattenedField, Payload } from "payload";

type Doc = Record<string, unknown>;
type RowId = (original: unknown) => unknown;

interface Shape {
  payload: Payload;
  /** Takes the value of one locale; without it, values keep their object with a value per locale. */
  locale?: string;
  rowId: RowId;
}

const isDoc = (value: unknown): value is Doc =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isLocalized = (field: FlattenedField, { payload }: Shape) =>
  Boolean(payload.config.localization && "localized" in field && field.localized);

const blockOf = (
  field: Extract<FlattenedField, { type: "blocks" }>,
  row: Doc,
  payload: Payload
): FlattenedBlock | undefined =>
  (field.blockReferences ?? field.blocks).find(
    (block): block is FlattenedBlock => typeof block !== "string" && block.slug === row.blockType
  ) ?? payload.blocks[row.blockType as keyof typeof payload.blocks];

const isStored = (field: FlattenedField) =>
  field.type !== "join" && !("virtual" in field && field.virtual);

/** Reads a value of a `locale: "all"` document by its field, so that ids inside JSON and rich text are left alone. */
export const shapeValue = (
  field: FlattenedField,
  value: unknown,
  shape: Shape,
  parentIsLocalized = false
): unknown => {
  if (!parentIsLocalized && isLocalized(field, shape)) {
    const byLocale = isDoc(value) ? value : {};
    return shape.locale
      ? shapeValue(field, byLocale[shape.locale], shape, true)
      : Object.fromEntries(
          Object.entries(byLocale).map(([code, entry]) => [
            code,
            shapeValue(field, entry, shape, true),
          ])
        );
  }
  const shapeChildren = (doc: Doc, fields: readonly FlattenedField[]): Doc => ({
    ...doc,
    ...Object.fromEntries(
      fields
        .filter(isStored)
        .map((child) => [child.name, shapeValue(child, doc[child.name], shape, parentIsLocalized)])
    ),
  });
  const shapeRow = (row: Doc, fields: readonly FlattenedField[]) => {
    const { id: _id, ...shaped } = shapeChildren(row, fields);
    const id = shape.rowId(row.id);
    return id === undefined ? shaped : { ...shaped, id };
  };
  if (field.type === "group" || field.type === "tab") {
    return shapeChildren(isDoc(value) ? value : {}, field.flattenedFields);
  }
  if (field.type === "array" && Array.isArray(value)) {
    return value.map((row) => shapeRow(row, field.flattenedFields));
  }
  if (field.type === "blocks" && Array.isArray(value)) {
    return value.map((row) =>
      shapeRow(row, blockOf(field, row, shape.payload)?.flattenedFields ?? [])
    );
  }
  return value ?? null;
};

// Databases return an unset value as null, as an empty list or not at all.
const withoutEmpty = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.length > 0 ? value.map(withoutEmpty) : undefined;
  if (!isDoc(value) || value instanceof Date) return value ?? undefined;
  const entries = Object.entries(value)
    .map(([key, entry]) => [key, withoutEmpty(entry)] as const)
    .filter(([, entry]) => entry !== undefined);
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
};

export const isSameValue = (
  field: FlattenedField,
  first: unknown,
  second: unknown,
  shape: Omit<Shape, "rowId">
) => {
  const comparable = (value: unknown) =>
    withoutEmpty(shapeValue(field, value, { ...shape, rowId: () => undefined }));
  return isDeepStrictEqual(comparable(first), comparable(second));
};

/** The same new id for the same original row, so a write per locale reaches the same rows. */
export const newRowIds = (): RowId => {
  const ids = new Map<unknown, string>();
  return (original) => {
    if (typeof original !== "string") return undefined;
    const id = ids.get(original) ?? randomBytes(12).toString("hex");
    ids.set(original, id);
    return id;
  };
};
