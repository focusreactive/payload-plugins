import type { FormState, Row, SanitizedDocumentPermissions } from "payload";

import type { ReferencedBlocks, SchemaField } from "../../shared/editableSchema/schemaOfFields.js";
import type { FieldStep } from "../../shared/fieldKey.js";
import type {
  VeLiveDocument,
  VeRemovedRow,
  VeRowOperation,
  VeRowOperationAnswer,
  VeRowOptions,
  VeRowsField,
} from "../../shared/protocol.js";
import type { RowsFieldConfig } from "./rowsFieldConfig.js";

import { FIELD_PATH_SEPARATOR, isRowIndex, pathOf } from "../../shared/fieldKey.js";
import { isPlainObject } from "../../shared/plainObject.js";
import {
  refusedRows,
  ROW_LIMIT_REACHED,
  ROWS_CHANGED,
  ROWS_NOT_EDITABLE,
  shapeOfRowsPath,
} from "../../shared/rowOperation.js";
import { mayUpdateFieldAt } from "./fieldPermissions.js";
import { rowsFieldConfigAt } from "./rowsFieldConfig.js";

export type RowActions = {
  move(args: { path: string; moveFromIndex: number; moveToIndex: number }): void;
  remove(args: { path: string; rowIndex: number }): void;
  duplicate(args: { path: string; rowIndex: number }): void;
  add(args: {
    path: string;
    rowIndex: number;
    schemaPath: string;
    blockType?: string;
    subFieldState: FormState;
  }): void;
};

export type RowsForm = {
  document: VeLiveDocument;
  entity: { slug: string; fields: readonly SchemaField[] } | null;
  referencedBlocks: ReferencedBlocks;
  isDisabled: boolean;
  permissions: SanitizedDocumentPermissions | undefined;
  readFormState(): FormState;
  actions: RowActions;
};

type HeldRows = {
  formPath: string;
  rows: readonly Row[];
  config: RowsFieldConfig;
  canUpdate: boolean;
};

type RemovedRowState = { blockType?: string; state: FormState };

export const NEW_ROW_TIME_LIMIT_MS = 2000;

export const NEW_ROW_CHECK_MS = 20;

const ROW_IS_GONE = -1;

const DONE: VeRowOperationAnswer = { ok: true };

const SERVER_ONLY_STATE: ReadonlySet<string> = new Set(["customComponents", "validate"]);

const idsOf = (rows: readonly Row[]): string[] => rows.map(({ id }) => String(id));

const stepsOf = (formPath: string, formState: FormState): FieldStep[] => {
  const segments = formPath.split(FIELD_PATH_SEPARATOR);
  return segments.map((segment, position): FieldStep => {
    const row = isRowIndex(segment)
      ? formState[pathOf(segments.slice(0, position))]?.rows?.[Number(segment)]
      : undefined;
    if (!row) return { name: segment };
    return { rowId: row.id, ...(row.blockType !== undefined && { blockType: row.blockType }) };
  });
};

const formPathOfRows = (
  path: string,
  rowId: string | undefined,
  formState: FormState
): string | null => {
  const holdsTheRow = (formPath: string): boolean => {
    const rows = formState[formPath]?.rows;
    return rows !== undefined && (rowId === undefined || idsOf(rows).includes(rowId));
  };
  if (holdsTheRow(path)) return path;
  if (rowId === undefined) return null;
  const shape = shapeOfRowsPath(path);
  const moved = Object.keys(formState).find(
    (formPath) => shapeOfRowsPath(formPath) === shape && holdsTheRow(formPath)
  );
  return moved ?? null;
};

const isOfAnotherLocale = (field: VeRowsField, { document }: RowsForm): boolean =>
  Boolean(document.locale) && field.locale !== document.locale;

const heldRowsOf = (
  form: RowsForm,
  field: VeRowsField,
  rowId: string | undefined
): HeldRows | null => {
  if (!form.entity) return null;
  const formState = form.readFormState();
  const formPath = formPathOfRows(field.path, rowId, formState);
  const config =
    formPath && rowsFieldConfigAt(form.entity, formPath, formState, form.referencedBlocks);
  if (!formPath || !config) return null;
  return {
    canUpdate: mayUpdateFieldAt(form.permissions, stepsOf(formPath, formState)),
    config,
    formPath,
    rows: formState[formPath]?.rows ?? [],
  };
};

const mayChange = ({ isDisabled }: RowsForm, { canUpdate, config }: HeldRows): boolean =>
  canUpdate && !config.readOnly && !isDisabled;

export const rowOptionsOf = (
  form: RowsForm,
  field: VeRowsField,
  rowId?: string
): VeRowOptions | null => {
  const held = isOfAnotherLocale(field, form) ? null : heldRowsOf(form, field, rowId);
  if (!held) return null;
  const { canUpdate, config, rows } = held;
  return {
    canUpdate: canUpdate && !form.isDisabled,
    kind: config.kind,
    maxRows: config.maxRows,
    minRows: config.minRows,
    readOnly: config.readOnly,
    rowIds: idsOf(rows),
  };
};

const stateOfRow = (formState: FormState, formPath: string, rowIndex: number): FormState => {
  const prefix = `${formPath}${FIELD_PATH_SEPARATOR}${rowIndex}${FIELD_PATH_SEPARATOR}`;
  const state: FormState = {};
  for (const [path, field] of Object.entries(formState)) {
    if (!path.startsWith(prefix)) continue;
    const kept = Object.entries(field).filter(([name]) => !SERVER_ONLY_STATE.has(name));
    state[path.slice(prefix.length)] = {
      ...Object.fromEntries(kept),
      ...(field.rows && {
        rows: field.rows.map(({ customComponents: _customComponents, ...row }) => row),
      }),
    };
  }
  return state;
};

const removedRowOf = (
  { formPath, rows }: HeldRows,
  rowIndex: number,
  formState: FormState
): VeRemovedRow => {
  const before = rows[rowIndex - 1];
  const after = rows[rowIndex + 1];
  const { blockType } = rows[rowIndex] ?? {};
  const row: RemovedRowState = {
    state: stateOfRow(formState, formPath, rowIndex),
    ...(blockType !== undefined && { blockType }),
  };
  if (before) return { beside: String(before.id), row, side: "after" };
  return { beside: after ? String(after.id) : null, row, side: "before" };
};

const isFormState = (value: unknown): value is FormState =>
  isPlainObject(value) && Object.values(value).every(isPlainObject);

const readRemovedRowState = (row: unknown): RemovedRowState | null => {
  if (!isPlainObject(row) || !isFormState(row.state)) return null;
  const { blockType, state } = row;
  if (blockType !== undefined && typeof blockType !== "string") return null;
  return { state, ...(blockType !== undefined && { blockType }) };
};

const idOfRowState = ({ state }: RemovedRowState): string | null => {
  const id = state.id?.value;
  return typeof id === "string" || typeof id === "number" ? String(id) : null;
};

const waitFor = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

const rowAddedTo = async (
  form: RowsForm,
  formPath: string,
  knownIds: readonly string[]
): Promise<string | undefined> => {
  const startedAt = Date.now();
  for (;;) {
    const ids = idsOf(form.readFormState()[formPath]?.rows ?? []);
    const added = ids.find((id) => !knownIds.includes(id));
    if (added !== undefined || Date.now() - startedAt >= NEW_ROW_TIME_LIMIT_MS) return added;
    await waitFor(NEW_ROW_CHECK_MS);
  }
};

const isFull = ({ config, rows }: HeldRows): boolean =>
  config.maxRows !== null && rows.length >= config.maxRows;

const move = (
  { actions }: RowsForm,
  held: HeldRows,
  rowIndex: number,
  by: -1 | 1
): VeRowOperationAnswer => {
  const moveToIndex = rowIndex + by;
  if (moveToIndex < 0 || moveToIndex >= held.rows.length) return refusedRows(ROW_LIMIT_REACHED);
  actions.move({ moveFromIndex: rowIndex, moveToIndex, path: held.formPath });
  return DONE;
};

const duplicate = async (
  form: RowsForm,
  held: HeldRows,
  rowIndex: number
): Promise<VeRowOperationAnswer> => {
  if (isFull(held)) return refusedRows(ROW_LIMIT_REACHED);
  form.actions.duplicate({ path: held.formPath, rowIndex });
  const newRowId = await rowAddedTo(form, held.formPath, idsOf(held.rows));
  return { ok: true, ...(newRowId !== undefined && { newRowId }) };
};

const remove = (form: RowsForm, held: HeldRows, rowIndex: number): VeRowOperationAnswer => {
  if (held.rows.length <= held.config.minRows) return refusedRows(ROW_LIMIT_REACHED);
  const removed = removedRowOf(held, rowIndex, form.readFormState());
  form.actions.remove({ path: held.formPath, rowIndex });
  return { ok: true, removed };
};

const indexBeside = (
  { rows }: HeldRows,
  { beside, side }: Extract<VeRowOperation, { type: "add" }>
): number | null => {
  if (beside === null) return rows.length === 0 ? 0 : null;
  const besideIndex = idsOf(rows).indexOf(beside);
  if (besideIndex === ROW_IS_GONE) return null;
  return side === "before" ? besideIndex : besideIndex + 1;
};

const putBack = (
  form: RowsForm,
  held: HeldRows,
  operation: Extract<VeRowOperation, { type: "add" }>
): VeRowOperationAnswer => {
  const removed = readRemovedRowState(operation.row);
  const rowId = removed && idOfRowState(removed);
  if (!removed || rowId === null) return refusedRows(ROWS_NOT_EDITABLE);
  const rowIndex = indexBeside(held, operation);
  if (rowIndex === null || idsOf(held.rows).includes(rowId)) return refusedRows(ROWS_CHANGED);
  if (isFull(held)) return refusedRows(ROW_LIMIT_REACHED);
  form.actions.add({
    path: held.formPath,
    rowIndex,
    schemaPath: held.config.schemaPath,
    subFieldState: removed.state,
    ...(removed.blockType !== undefined && { blockType: removed.blockType }),
  });
  return { newRowId: rowId, ok: true };
};

const anchorOf = (operation: VeRowOperation): string | undefined =>
  operation.type === "add" ? (operation.beside ?? undefined) : operation.rowId;

export async function operateOnRows(
  form: RowsForm,
  field: VeRowsField,
  operation: VeRowOperation
): Promise<VeRowOperationAnswer> {
  if (isOfAnotherLocale(field, form)) return refusedRows(ROWS_NOT_EDITABLE);
  const held = heldRowsOf(form, field, anchorOf(operation));
  if (!held) return refusedRows(ROWS_CHANGED);
  if (!mayChange(form, held)) return refusedRows(ROWS_NOT_EDITABLE);
  if (operation.type === "add") {
    return operation.row === undefined
      ? refusedRows(ROWS_NOT_EDITABLE)
      : putBack(form, held, operation);
  }
  const rowIndex = idsOf(held.rows).indexOf(operation.rowId);
  if (rowIndex === ROW_IS_GONE) return refusedRows(ROWS_CHANGED);
  if (operation.type === "move") return move(form, held, rowIndex, operation.by);
  if (operation.type === "duplicate") return duplicate(form, held, rowIndex);
  if (operation.type === "remove") return remove(form, held, rowIndex);
  return refusedRows(ROWS_NOT_EDITABLE);
}
