import type { PlainObject } from "./plainObject.js";
import type { BlocksBySlug } from "./rowsFieldSchema.js";

import { isPlainObject } from "./plainObject.js";
import { mapEditorNodes, rootOf } from "./richText/editorNodes.js";
import { declaredBlocksOf, listOf, slugOfBlock } from "./rowsFieldSchema.js";

export type FreshIds = { newId(): string; referencedBlocks: BlocksBySlug };

const ROW_ID = "id";

const NODES_WITH_AN_ID_OF_THEIR_OWN: ReadonlySet<unknown> = new Set(["block", "inlineBlock"]);

const FIELDS_HOLDING_FIELDS: ReadonlySet<unknown> = new Set(["row", "collapsible", "group", "tab"]);

const withFreshNodeIds = (editorState: PlainObject, newId: () => string): PlainObject => {
  const root = mapEditorNodes(editorState.root, (node) => {
    const { fields, type } = node;
    if (!NODES_WITH_AN_ID_OF_THEIR_OWN.has(type) || !isPlainObject(fields)) return node;
    return { ...node, fields: { ...fields, [ROW_ID]: newId() } };
  });
  return { ...editorState, root };
};

const inFields = {
  of: (holder: PlainObject, _fields: readonly unknown[], _held: FreshIds): PlainObject => holder,
};

const freshValueOf = (held: unknown, field: PlainObject, fresh: FreshIds): unknown => {
  if (field.type === "array") {
    return listOf(held).map((row) =>
      isPlainObject(row)
        ? { ...inFields.of(row, listOf(field.fields), fresh), [ROW_ID]: fresh.newId() }
        : row
    );
  }
  if (field.type === "blocks") {
    const blocks = declaredBlocksOf(field, fresh.referencedBlocks);
    return listOf(held).map((row) => {
      if (!isPlainObject(row)) return row;
      const block = blocks.find((declared) => slugOfBlock(declared) === row.blockType);
      return { ...inFields.of(row, listOf(block?.fields), fresh), [ROW_ID]: fresh.newId() };
    });
  }
  if (!isPlainObject(held)) return held;
  if (field.type === "richText") return rootOf(held) ? withFreshNodeIds(held, fresh.newId) : held;
  return FIELDS_HOLDING_FIELDS.has(field.type)
    ? inFields.of(held, listOf(field.fields), fresh)
    : held;
};

const tabsAsFields = (field: PlainObject): readonly unknown[] =>
  listOf(field.tabs).map((tab) => (isPlainObject(tab) ? { ...tab, type: "tab" } : tab));

const withFreshIdsOfField = (holder: PlainObject, field: PlainObject, fresh: FreshIds) => {
  if (field.type === "tabs") return inFields.of(holder, tabsAsFields(field), fresh);
  if (typeof field.name !== "string") {
    return FIELDS_HOLDING_FIELDS.has(field.type)
      ? inFields.of(holder, listOf(field.fields), fresh)
      : holder;
  }
  const held = holder[field.name];
  if (held === undefined || held === null) return holder;
  return { ...holder, [field.name]: freshValueOf(held, field, fresh) };
};

inFields.of = (holder: PlainObject, fields: readonly unknown[], fresh: FreshIds): PlainObject => {
  return fields
    .filter(isPlainObject)
    .reduce((held, field) => withFreshIdsOfField(held, field, fresh), holder);
};

export const withFreshIdsIn = (
  holder: PlainObject,
  fields: readonly unknown[],
  held: FreshIds
): PlainObject => inFields.of(holder, fields, held);
