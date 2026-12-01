import type { PlainObject } from "./plainObject.js";
import type { VeRowOperation, VeRowRefusal, VeRowsKind } from "./protocol.js";

import { isPlainObject } from "./plainObject.js";
import { mapEditorNodes, rootOf } from "./richText/editorNodes.js";
import {
  ROW_AT_THE_EDGE,
  ROW_LIMIT_REACHED,
  ROWS_CHANGED,
  ROWS_NOT_EDITABLE,
} from "./rowOperation.js";

export type StoredRow = PlainObject;

export type RowsOfAField = {
  kind: VeRowsKind;
  minRows: number;
  maxRows: number | null;
  isSortable: boolean;
  blockSlugs: readonly string[];
  hidableBlockSlugs: readonly string[];
  isHidableArray: boolean;
  visibilityField: string | null;
};

export type RowWriteDeps = { newId(): string };

export type RestoredRow = { row: StoredRow; after: string | null };

export type RowWrite =
  | { type: "move"; rowId: string; by: -1 | 1 }
  | { type: "duplicate"; rowId: string }
  | { type: "remove"; rowId: string }
  | { type: "setVisibility"; rowId: string; hidden: boolean }
  | {
      type: "add";
      beside: string | null;
      side: "after" | "before";
      blockType?: string;
      data?: PlainObject;
    }
  | ({ type: "restore" } & RestoredRow);

export type WrittenRows = {
  rows: StoredRow[];
  newRowId?: string;
  removed?: RestoredRow;
};

export type RowWriteResult = WrittenRows | { refusal: VeRowRefusal };

const ROW_ID = "id";

const BLOCK_TYPE = "blockType";

const ROW_IS_GONE = -1;

const ROOT_NODE_TYPE = "root";

const NODES_WITH_FIELDS_OF_THEIR_OWN: ReadonlySet<unknown> = new Set(["block", "inlineBlock"]);

const refused = (refusal: VeRowRefusal): RowWriteResult => ({ refusal });

const idOf = (row: StoredRow): string => String(row[ROW_ID]);

const indexOf = (rows: readonly StoredRow[], rowId: string): number =>
  rows.findIndex((row) => idOf(row) === rowId);

const isFull = (rows: readonly StoredRow[], { maxRows }: RowsOfAField): boolean =>
  Boolean(maxRows) && rows.length >= (maxRows ?? 0);

const isRichText = (value: PlainObject): boolean => rootOf(value)?.type === ROOT_NODE_TYPE;

export const withFreshIds = (value: unknown, newId: () => string): unknown => {
  if (Array.isArray(value)) {
    return value.map((entry: unknown) =>
      isPlainObject(entry) && typeof entry[ROW_ID] === "string"
        ? { ...(withFreshIds(entry, newId) as PlainObject), [ROW_ID]: newId() }
        : withFreshIds(entry, newId)
    );
  }
  if (!isPlainObject(value)) return value;
  if (!isRichText(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([name, held]) => [name, withFreshIds(held, newId)])
    );
  }
  const root = mapEditorNodes(value.root, (node) => {
    const { fields, type } = node;
    if (!NODES_WITH_FIELDS_OF_THEIR_OWN.has(type) || !isPlainObject(fields)) return node;
    return { ...node, fields: { ...(withFreshIds(fields, newId) as object), [ROW_ID]: newId() } };
  });
  return { ...value, root };
};

const newRowOf = (
  { blockType, data = {} }: Extract<RowWrite, { type: "add" }>,
  { newId }: RowWriteDeps
): StoredRow => {
  const { [ROW_ID]: _id, [BLOCK_TYPE]: _blockType, ...held } = data;
  return {
    ...(withFreshIds(held, newId) as PlainObject),
    [ROW_ID]: newId(),
    ...(blockType !== undefined && { [BLOCK_TYPE]: blockType }),
  };
};

const takesBlock = ({ blockSlugs, kind }: RowsOfAField, blockType: unknown): boolean =>
  kind === "array" ? blockType === undefined : blockSlugs.includes(String(blockType));

const placeBeside = (
  rows: readonly StoredRow[],
  beside: string | null,
  side: "after" | "before"
): number | null => {
  if (beside === null) return rows.length === 0 ? 0 : null;
  const besideAt = indexOf(rows, beside);
  if (besideAt === ROW_IS_GONE) return null;
  return side === "before" ? besideAt : besideAt + 1;
};

const withRowAt = (rows: readonly StoredRow[], index: number, row: StoredRow): StoredRow[] => [
  ...rows.slice(0, index),
  row,
  ...rows.slice(index),
];

const add = (
  rows: readonly StoredRow[],
  field: RowsOfAField,
  write: Extract<RowWrite, { type: "add" }>,
  deps: RowWriteDeps
): RowWriteResult => {
  if (!takesBlock(field, write.blockType)) return refused(ROWS_NOT_EDITABLE);
  const index = placeBeside(rows, write.beside, write.side);
  if (index === null) return refused(ROWS_CHANGED);
  if (isFull(rows, field)) return refused(ROW_LIMIT_REACHED);
  const row = newRowOf(write, deps);
  return { newRowId: idOf(row), rows: withRowAt(rows, index, row) };
};

const restore = (
  rows: readonly StoredRow[],
  field: RowsOfAField,
  { after, row }: RestoredRow
): RowWriteResult => {
  if (!takesBlock(field, row[BLOCK_TYPE]) || typeof row[ROW_ID] !== "string") {
    return refused(ROWS_CHANGED);
  }
  const index = after === null ? 0 : indexOf(rows, after) + 1;
  const isAfterAGoneRow = after !== null && index === 0;
  if (isAfterAGoneRow || indexOf(rows, idOf(row)) !== ROW_IS_GONE) return refused(ROWS_CHANGED);
  if (isFull(rows, field)) return refused(ROW_LIMIT_REACHED);
  return { newRowId: idOf(row), rows: withRowAt(rows, index, row) };
};

const isHidable = (
  { hidableBlockSlugs, isHidableArray, kind, visibilityField }: RowsOfAField,
  row: StoredRow
): boolean => {
  if (visibilityField === null) return false;
  return kind === "array" ? isHidableArray : hidableBlockSlugs.includes(String(row[BLOCK_TYPE]));
};

const onARow = (
  rows: readonly StoredRow[],
  field: RowsOfAField,
  write: Exclude<RowWrite, { type: "add" | "restore" }>,
  { newId }: RowWriteDeps
): RowWriteResult => {
  const index = indexOf(rows, write.rowId);
  const row = rows[index];
  if (!row) return refused(ROWS_CHANGED);
  if (write.type === "move") {
    if (!field.isSortable) return refused(ROWS_NOT_EDITABLE);
    const to = index + write.by;
    if (to < 0 || to >= rows.length) return refused(ROW_AT_THE_EDGE);
    const others = rows.filter((_row, position) => position !== index);
    return { rows: withRowAt(others, to, row) };
  }
  if (write.type === "duplicate") {
    if (isFull(rows, field)) return refused(ROW_LIMIT_REACHED);
    const copy = { ...(withFreshIds(row, newId) as PlainObject), [ROW_ID]: newId() };
    return { newRowId: idOf(copy), rows: withRowAt(rows, index + 1, copy) };
  }
  if (write.type === "remove") {
    if (rows.length <= field.minRows) return refused(ROW_LIMIT_REACHED);
    const before = rows[index - 1];
    return {
      removed: { after: before ? idOf(before) : null, row },
      rows: rows.filter((_row, position) => position !== index),
    };
  }
  if (!isHidable(field, row) || field.visibilityField === null) return refused(ROWS_NOT_EDITABLE);
  const shown = { ...row, [field.visibilityField]: write.hidden };
  return { rows: rows.map((held, position) => (position === index ? shown : held)) };
};

export const applyRowOperation = (
  rows: readonly StoredRow[],
  field: RowsOfAField,
  write: RowWrite,
  deps: RowWriteDeps
): RowWriteResult => {
  if (write.type === "add") return add(rows, field, write, deps);
  if (write.type === "restore") return restore(rows, field, write);
  return onARow(rows, field, write, deps);
};

export const rowWriteOf = (
  operation: Exclude<VeRowOperation, { type: "restore" }>,
  data?: PlainObject
): RowWrite =>
  operation.type === "add"
    ? {
        beside: operation.beside,
        side: operation.side,
        type: "add",
        ...(operation.blockType !== undefined && { blockType: operation.blockType }),
        ...(data !== undefined && { data }),
      }
    : operation;
