import type { FormState, Row, SanitizedDocumentPermissions } from "payload";

import type { ReferencedBlocks, SchemaField } from "../../shared/editableSchema/schemaOfFields.js";
import type { FieldStep } from "../../shared/fieldKey.js";
import type {
  VeLiveDocument,
  VeRowOperation,
  VeRowOperationAnswer,
  VeRowOptions,
  VeRowsField,
} from "../../shared/protocol.js";
import type { RemovedRow, RemovedRows } from "./removedRows.js";
import type { RowsFieldConfig } from "./rowsFieldConfig.js";

import { FIELD_PATH_SEPARATOR, isRowIndex, pathOf } from "../../shared/fieldKey.js";
import {
  refusedRows,
  ROW_AT_THE_EDGE,
  ROW_LIMIT_REACHED,
  ROWS_CHANGED,
  ROWS_NOT_EDITABLE,
  shapeOfRowsPath,
} from "../../shared/rowOperation.js";
import { documentAddressOf } from "../../shared/veDocument.js";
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
  hasSeveralLocales: boolean;
  actions: RowActions;
  removedRows: RemovedRows;
};

type HeldRows = {
  formPath: string;
  rows: readonly Row[];
  config: RowsFieldConfig;
  canUpdate: boolean;
};

export const NEW_ROW_TIME_LIMIT_MS = 2000;

export const NEW_ROW_CHECK_MS = 20;

const ROW_IS_GONE = -1;

const DONE: VeRowOperationAnswer = { ok: true };

const RENDERED_STATE: ReadonlySet<string> = new Set([
  "customComponents",
  "lastRenderedPath",
  "validate",
]);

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

const parentRowIdsOf = (formPath: string, formState: FormState): string[] =>
  stepsOf(formPath, formState).flatMap((step) => ("rowId" in step ? [step.rowId] : []));

const isSameList = (one: readonly string[], other: readonly string[]): boolean =>
  one.length === other.length && one.every((entry, position) => entry === other[position]);

const formPathOfRemovedRow = (
  { parentRowIds, shape }: RemovedRow,
  formState: FormState
): string | null => {
  const formPath = Object.keys(formState).find(
    (candidate) =>
      formState[candidate]?.rows !== undefined &&
      shapeOfRowsPath(candidate) === shape &&
      isSameList(parentRowIdsOf(candidate, formState), parentRowIds)
  );
  return formPath ?? null;
};

const heldRowsAt = (form: RowsForm, formPath: string | null): HeldRows | null => {
  if (!form.entity || formPath === null) return null;
  const formState = form.readFormState();
  const config = rowsFieldConfigAt(form.entity, formPath, formState, form.referencedBlocks);
  if (!config) return null;
  return {
    canUpdate: mayUpdateFieldAt(form.permissions, stepsOf(formPath, formState)),
    config,
    formPath,
    rows: formState[formPath]?.rows ?? [],
  };
};

const heldRowsOf = (
  form: RowsForm,
  field: VeRowsField,
  rowId: string | undefined
): HeldRows | null => heldRowsAt(form, formPathOfRows(field.path, rowId, form.readFormState()));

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
    isSortable: config.isSortable,
    kind: config.kind,
    maxRows: config.maxRows,
    minRows: config.minRows,
    readOnly: config.readOnly,
    rowIds: idsOf(rows),
  };
};

const withoutWhatTheAdminRendered = (rows: readonly Row[]): Row[] =>
  rows.map((row) =>
    Object.fromEntries(Object.entries(row).filter(([name]) => !RENDERED_STATE.has(name)))
  ) as Row[];

const stateOfRow = (formState: FormState, formPath: string, rowIndex: number): FormState => {
  const prefix = `${formPath}${FIELD_PATH_SEPARATOR}${rowIndex}${FIELD_PATH_SEPARATOR}`;
  const state: FormState = {};
  for (const [path, field] of Object.entries(formState)) {
    if (!path.startsWith(prefix)) continue;
    const kept = Object.entries(field).filter(([name]) => !RENDERED_STATE.has(name));
    state[path.slice(prefix.length)] = {
      ...Object.fromEntries(kept),
      ...(field.rows && { rows: withoutWhatTheAdminRendered(field.rows) }),
    };
  }
  return state;
};

const formOf = ({ document }: RowsForm): string =>
  JSON.stringify([documentAddressOf(document), document.locale ?? null]);

const removedRowOf = (
  form: RowsForm,
  { config, formPath, rows }: HeldRows,
  rowIndex: number
): RemovedRow => {
  const formState = form.readFormState();
  const before = rows[rowIndex - 1];
  const after = rows[rowIndex + 1];
  const { blockType, id } = rows[rowIndex] ?? {};
  return {
    beside: String(before?.id ?? after?.id ?? "") || null,
    formOf: formOf(form),
    holdsValuesOfOtherLocales: form.hasSeveralLocales && config.holdsValuesOfOtherLocales,
    parentRowIds: parentRowIdsOf(formPath, formState),
    rowId: String(id),
    shape: shapeOfRowsPath(formPath),
    side: before ? "after" : "before",
    state: stateOfRow(formState, formPath, rowIndex),
    ...(blockType !== undefined && { blockType }),
  };
};

const waitFor = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

const copyOfRow = async (
  form: RowsForm,
  formPath: string,
  rowIndex: number,
  knownIds: readonly string[]
): Promise<string | undefined> => {
  const startedAt = Date.now();
  for (;;) {
    const copy = form.readFormState()[formPath]?.rows?.[rowIndex + 1];
    const copyId = copy && !knownIds.includes(String(copy.id)) ? String(copy.id) : undefined;
    if (copyId !== undefined || Date.now() - startedAt >= NEW_ROW_TIME_LIMIT_MS) return copyId;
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
  if (!held.config.isSortable) return refusedRows(ROWS_NOT_EDITABLE);
  const moveToIndex = rowIndex + by;
  if (moveToIndex < 0 || moveToIndex >= held.rows.length) return refusedRows(ROW_AT_THE_EDGE);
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
  const newRowId = await copyOfRow(form, held.formPath, rowIndex, idsOf(held.rows));
  return { ok: true, ...(newRowId !== undefined && { newRowId }) };
};

const remove = (form: RowsForm, held: HeldRows, rowIndex: number): VeRowOperationAnswer => {
  if (held.rows.length <= held.config.minRows) return refusedRows(ROW_LIMIT_REACHED);
  const restoreToken = form.removedRows.keep(removedRowOf(form, held, rowIndex));
  form.actions.remove({ path: held.formPath, rowIndex });
  return { ok: true, restoreToken };
};

const indexBeside = ({ rows }: HeldRows, { beside, side }: RemovedRow): number | null => {
  if (beside === null) return rows.length === 0 ? 0 : null;
  const besideIndex = idsOf(rows).indexOf(beside);
  if (besideIndex === ROW_IS_GONE) return null;
  return side === "before" ? besideIndex : besideIndex + 1;
};

const takesBlockOf = ({ config }: HeldRows, { blockType }: RemovedRow): boolean =>
  config.kind === "array" ? blockType === undefined : config.blockSlugs.includes(blockType ?? "");

const restore = (form: RowsForm, token: string): VeRowOperationAnswer => {
  const kept = form.removedRows.kept(token);
  const removed = kept?.formOf === formOf(form) ? kept : null;
  const held = removed && heldRowsAt(form, formPathOfRemovedRow(removed, form.readFormState()));
  if (!removed || !held) return refusedRows(ROWS_CHANGED);
  if (!mayChange(form, held)) return refusedRows(ROWS_NOT_EDITABLE);
  const rowIndex = indexBeside(held, removed);
  if (rowIndex === null || idsOf(held.rows).includes(removed.rowId)) {
    return refusedRows(ROWS_CHANGED);
  }
  if (!takesBlockOf(held, removed)) return refusedRows(ROWS_CHANGED);
  if (isFull(held)) return refusedRows(ROW_LIMIT_REACHED);
  form.removedRows.forget();
  form.actions.add({
    path: held.formPath,
    rowIndex,
    schemaPath: held.config.schemaPath,
    subFieldState: removed.state,
    ...(removed.blockType !== undefined && { blockType: removed.blockType }),
  });
  return {
    newRowId: removed.rowId,
    ok: true,
    ...(removed.holdsValuesOfOtherLocales && { inOneLocaleOnly: true }),
  };
};

export async function operateOnRows(
  form: RowsForm,
  field: VeRowsField,
  operation: VeRowOperation
): Promise<VeRowOperationAnswer> {
  if (isOfAnotherLocale(field, form)) return refusedRows(ROWS_NOT_EDITABLE);
  if (operation.type === "restore") return restore(form, operation.token);
  if (operation.type === "add" || operation.type === "setVisibility") {
    return refusedRows(ROWS_NOT_EDITABLE);
  }
  const held = heldRowsOf(form, field, operation.rowId);
  const rowIndex = held ? idsOf(held.rows).indexOf(operation.rowId) : ROW_IS_GONE;
  if (!held || rowIndex === ROW_IS_GONE) return refusedRows(ROWS_CHANGED);
  if (!mayChange(form, held)) return refusedRows(ROWS_NOT_EDITABLE);
  if (operation.type === "move") return move(form, held, rowIndex, operation.by);
  if (operation.type === "duplicate") return duplicate(form, held, rowIndex);
  return remove(form, held, rowIndex);
}
