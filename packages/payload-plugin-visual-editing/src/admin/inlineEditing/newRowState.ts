import type { FormState, Row } from "payload";

import type { EditorNode } from "../../shared/richText/editorNodes.js";

import { FIELD_PATH_SEPARATOR } from "../../shared/fieldKey.js";
import { isPlainObject } from "../../shared/plainObject.js";
import { mapEditorNodes, rootOf } from "../../shared/richText/editorNodes.js";

const ROW_ID_FIELD = "id";

const ROW_ID_BYTES = 12;

const HEX = 16;

const ROOT_NODE_TYPE = "root";

const NODES_WITH_FIELDS_OF_THEIR_OWN: ReadonlySet<unknown> = new Set(["block", "inlineBlock"]);

export const RENDERED_STATE: ReadonlySet<string> = new Set([
  "addedByServer",
  "customComponents",
  "lastRenderedPath",
  "validate",
]);

export const withoutWhatTheAdminRendered = (rows: readonly Row[]): Row[] =>
  rows.map((row) =>
    Object.fromEntries(Object.entries(row).filter(([name]) => !RENDERED_STATE.has(name)))
  ) as Row[];

const freshId = (): string =>
  [...crypto.getRandomValues(new Uint8Array(ROW_ID_BYTES))]
    .map((byte) => byte.toString(HEX).padStart(2, "0"))
    .join("");

const idOf = (id: string): FormState[string] => ({
  initialValue: id,
  passesCondition: true,
  valid: true,
  value: id,
});

export const isRichText = (value: unknown): value is { root: EditorNode } =>
  rootOf(value)?.type === ROOT_NODE_TYPE;

export const withFreshNodeIds = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(withFreshNodeIds);
  if (!isPlainObject(value)) return value;
  if (!isRichText(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([name, held]) => [name, withFreshNodeIds(held)])
    );
  }
  const root = mapEditorNodes(value.root, (node) => {
    const { fields, type } = node;
    if (!NODES_WITH_FIELDS_OF_THEIR_OWN.has(type) || !isPlainObject(fields)) return node;
    return { ...node, fields: { ...(withFreshNodeIds(fields) as object), id: freshId() } };
  });
  return { ...value, root };
};

const withFreshRichText = (field: FormState[string]): FormState[string] => {
  if (!isRichText(field.value)) return field;
  const value = withFreshNodeIds(field.value);
  return { ...field, value, ...("initialValue" in field && { initialValue: value }) };
};

export const stateOfANewRow = (built: FormState): FormState => {
  const state: FormState = {};
  for (const [path, field] of Object.entries(built)) {
    if (path === ROW_ID_FIELD) continue;
    const kept = Object.entries(field).filter(([name]) => !RENDERED_STATE.has(name));
    state[path] = withFreshRichText(Object.fromEntries(kept));
  }
  for (const [path, field] of Object.entries(state)) {
    if (!field.rows) continue;
    field.rows = withoutWhatTheAdminRendered(field.rows).map((row, rowIndex) => {
      const id = freshId();
      state[[path, rowIndex, ROW_ID_FIELD].join(FIELD_PATH_SEPARATOR)] = idOf(id);
      return { ...row, id };
    });
  }
  return state;
};
