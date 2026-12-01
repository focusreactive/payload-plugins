import type { PlainObject } from "./plainObject.js";

import { FIELD_PATH_SEPARATOR, isRowIndex } from "./fieldKey.js";
import { isPlainObject } from "./plainObject.js";

export type BlocksBySlug = Readonly<Record<string, unknown>>;

const UNNAMED_HOLDERS: ReadonlySet<unknown> = new Set(["row", "collapsible", "group", "tab"]);

const NAMED_HOLDERS: ReadonlySet<unknown> = new Set(["group", "tab"]);

const ROWS_FIELDS: ReadonlySet<unknown> = new Set(["array", "blocks"]);

export const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

export const holdsNamedFields = ({ type }: PlainObject): boolean => NAMED_HOLDERS.has(type);

export const holdsRows = ({ type }: PlainObject): boolean => ROWS_FIELDS.has(type);

export const slugOfBlock = ({ slug }: PlainObject): string =>
  typeof slug === "string" ? slug : "";

const fieldsBesideOf = (field: PlainObject): readonly unknown[] => {
  if (field.type === "tabs") {
    return listOf(field.tabs).map((tab) => (isPlainObject(tab) ? { ...tab, type: "tab" } : tab));
  }
  const isUnnamedHolder = typeof field.name !== "string" && UNNAMED_HOLDERS.has(field.type);
  return isUnnamedHolder ? listOf(field.fields) : [];
};

export const namedFieldIn = (fields: readonly unknown[], name: string): PlainObject | null => {
  for (const field of fields.filter(isPlainObject)) {
    if (field.name === name) return field;
    const nested = namedFieldIn(fieldsBesideOf(field), name);
    if (nested) return nested;
  }
  return null;
};

export const declaredBlocksOf = (
  { blockReferences, blocks }: PlainObject,
  referencedBlocks: BlocksBySlug
): PlainObject[] =>
  [...listOf(blockReferences), ...listOf(blocks)]
    .map((block) => (typeof block === "string" ? referencedBlocks[block] : block))
    .filter(isPlainObject);

type Walked = { fieldLists: readonly (readonly unknown[])[]; rowsFields: readonly PlainObject[] };

const fieldListsOfRows = (
  rowsFields: readonly PlainObject[],
  referencedBlocks: BlocksBySlug
): (readonly unknown[])[] =>
  rowsFields.flatMap((rowsField) =>
    rowsField.type === "array"
      ? [listOf(rowsField.fields)]
      : declaredBlocksOf(rowsField, referencedBlocks).map((block) => listOf(block.fields))
  );

const stepInto = (walked: Walked, segment: string, referencedBlocks: BlocksBySlug): Walked => {
  if (walked.rowsFields.length > 0) {
    const fieldLists = isRowIndex(segment)
      ? fieldListsOfRows(walked.rowsFields, referencedBlocks)
      : [];
    return { fieldLists, rowsFields: [] };
  }
  const named = walked.fieldLists.flatMap((fields): PlainObject[] => {
    const field = namedFieldIn(fields, segment);
    return field ? [field] : [];
  });
  return {
    fieldLists: named.filter(holdsNamedFields).map((field) => listOf(field.fields)),
    rowsFields: named.filter(holdsRows),
  };
};

export const blockSlugsAt = (
  fields: readonly unknown[],
  path: string,
  referencedBlocks: BlocksBySlug
): string[] => {
  const start: Walked = { fieldLists: [fields], rowsFields: [] };
  const { rowsFields } = path
    .split(FIELD_PATH_SEPARATOR)
    .reduce((walked, segment) => stepInto(walked, segment, referencedBlocks), start);
  const slugs = rowsFields
    .filter(({ type }) => type === "blocks")
    .flatMap((rowsField) => declaredBlocksOf(rowsField, referencedBlocks).map(slugOfBlock));
  return [...new Set(slugs)].filter((slug) => slug !== "");
};
