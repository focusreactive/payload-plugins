import type { PlainObject } from "../../shared/plainObject.js";
import type { BlocksBySlug } from "../../shared/rowsFieldSchema.js";

import { isPlainObject } from "../../shared/plainObject.js";
import { declaredBlocksOf, listOf, slugOfBlock } from "../../shared/rowsFieldSchema.js";

const RELATED: ReadonlySet<unknown> = new Set(["relationship", "upload"]);

const HELD_BESIDE_WHEN_MANY: ReadonlySet<unknown> = new Set(["number", "text"]);

const FIELDS_HOLDING_FIELDS: ReadonlySet<unknown> = new Set(["row", "collapsible", "group", "tab"]);

const NO_VALUES: readonly unknown[] = [];

const isAListBesideItsRow = ({ hasMany, type }: PlainObject): boolean =>
  hasMany === true && HELD_BESIDE_WHEN_MANY.has(type);

const tabsAsFields = (field: PlainObject): readonly unknown[] =>
  listOf(field.tabs).map((tab) => (isPlainObject(tab) ? { ...tab, type: "tab" } : tab));

const inFields = {
  of: (holder: PlainObject, _fields: readonly unknown[], _held: BlocksBySlug): PlainObject =>
    holder,
};

const explicitValueOf = (held: unknown, field: PlainObject, blocks: BlocksBySlug): unknown => {
  if (RELATED.has(field.type)) return held === undefined ? null : held;
  if (isAListBesideItsRow(field)) return held ?? NO_VALUES;
  if (field.type === "array") {
    return listOf(held).map((row) =>
      isPlainObject(row) ? inFields.of(row, listOf(field.fields), blocks) : row
    );
  }
  if (field.type === "blocks") {
    const declared = declaredBlocksOf(field, blocks);
    return listOf(held).map((row) => {
      if (!isPlainObject(row)) return row;
      const block = declared.find((candidate) => slugOfBlock(candidate) === row.blockType);
      return inFields.of(row, listOf(block?.fields), blocks);
    });
  }
  if (!FIELDS_HOLDING_FIELDS.has(field.type)) return held;
  return inFields.of(isPlainObject(held) ? held : {}, listOf(field.fields), blocks);
};

const withExplicitValueOf = (holder: PlainObject, field: PlainObject, blocks: BlocksBySlug) => {
  if (field.type === "tabs") return inFields.of(holder, tabsAsFields(field), blocks);
  if (typeof field.name !== "string") {
    return FIELDS_HOLDING_FIELDS.has(field.type)
      ? inFields.of(holder, listOf(field.fields), blocks)
      : holder;
  }
  const isHeldAtAll = field.name in holder || !["array", "blocks"].includes(String(field.type));
  if (!isHeldAtAll) return holder;
  return { ...holder, [field.name]: explicitValueOf(holder[field.name], field, blocks) };
};

inFields.of = (
  holder: PlainObject,
  fields: readonly unknown[],
  blocks: BlocksBySlug
): PlainObject => {
  return fields
    .filter(isPlainObject)
    .reduce((held, field) => withExplicitValueOf(held, field, blocks), holder);
};

export const withExplicitValuesIn = (
  holder: PlainObject,
  fields: readonly unknown[],
  held: BlocksBySlug
): PlainObject => inFields.of(holder, fields, held);

export const withExplicitValues = (
  value: unknown,
  field: PlainObject | null,
  blocks: BlocksBySlug
): unknown => (field ? explicitValueOf(value, field, blocks) : value);
