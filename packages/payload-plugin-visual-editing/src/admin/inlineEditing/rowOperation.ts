import type { FormState, Row, SanitizedDocumentPermissions } from "payload";

import type { ReferencedBlocks, SchemaField } from "../../shared/editableSchema/schemaOfFields.js";
import type { FieldStep } from "../../shared/fieldKey.js";
import type {
  VeBlockOption,
  VeBlockTemplateData,
  VeLiveDocument,
  VeNewRow,
  VeRowOperation,
  VeRowOperationAnswer,
  VeRowOptions,
  VeRowPlace,
  VeRowRefusal,
  VeRowsField,
} from "../../shared/protocol.js";
import type { PlainObject } from "../../shared/plainObject.js";
import type { PreparedRows } from "./preparedRows.js";
import type { RemovedRow, RemovedRows } from "./removedRows.js";
import type { RowsFieldConfig } from "./rowsFieldConfig.js";

import { FIELD_PATH_SEPARATOR, isRowIndex, pathOf } from "../../shared/fieldKey.js";
import {
  refusedRows,
  ROW_AT_THE_EDGE,
  ROW_OPERATION_FAILED,
  ROW_LIMIT_REACHED,
  ROWS_CHANGED,
  ROWS_NOT_EDITABLE,
  ROWS_STILL_LOADING,
  shapeOfRowsPath,
} from "../../shared/rowOperation.js";
import { isPlainObject } from "../../shared/plainObject.js";
import { documentAddressOf } from "../../shared/veDocument.js";
import { formPathOfKey } from "../openField/formPathOfKey.js";
import { mayUpdateFieldAt } from "./fieldPermissions.js";
import {
  isRichText,
  RENDERED_STATE,
  stateOfANewRow,
  withFreshNodeIds,
  withoutWhatTheAdminRendered,
} from "./newRowState.js";
import { rowsFieldConfigAt } from "./rowsFieldConfig.js";
import { showOrHide, visibilityOfRows } from "./rowVisibility.js";
import type { Deadline, UntilRendered } from "./settlingRows.js";

import {
  deadlineIn,
  haveRowsSettled,
  isPast,
  ROW_ADD_ANSWER_TOLD_WITHIN_MS,
  ROW_ADD_TIME_LIMIT_MS,
  ROW_ANSWER_TOLD_WITHIN_MS,
  ROW_OPERATION_TIME_LIMIT_MS,
  TIMED_OUT,
  withinDeadline,
} from "./settlingRows.js";

export type RowActions = {
  set(args: { path: string; value: unknown }): void;
  move(args: { path: string; moveFromIndex: number; moveToIndex: number }): void;
  remove(args: { path: string; rowIndex: number }): void;
  duplicate(args: { path: string; rowIndex: number }): void;
  add(args: {
    path: string;
    rowIndex: number;
    schemaPath: string;
    blockType?: string;
    subFieldState?: FormState;
  }): void;
};

export type RowsForm = {
  document: VeLiveDocument;
  entity: { slug: string; fields: readonly SchemaField[] } | null;
  referencedBlocks: ReferencedBlocks;
  isDisabled: boolean;
  isSaving(): boolean;
  visibilityField: string | null;
  untilRendered?: UntilRendered;
  permissions: SanitizedDocumentPermissions | undefined;
  readFormState(): FormState;
  hasSeveralLocales: boolean;
  actions: RowActions;
  removedRows: RemovedRows;
  languages: readonly string[];
};

export type RowStateBuilder = {
  stateOf(
    schemaPath: string,
    data: Record<string, unknown>,
    signal?: AbortSignal
  ): Promise<FormState | null>;
};

export type StateOfARow = { state: FormState | null };

export type RowTemplates = RowStateBuilder & {
  dataOf(
    field: VeRowsField,
    templateId: string,
    signal?: AbortSignal
  ): Promise<VeBlockTemplateData | null>;
  prepared?: PreparedRows<PreparedRowState>;
};

export type PreparedRowState = StateOfARow | Refused;

export type TurnOfARowOperation = {
  builder: RowTemplates;
  mutatesBefore: Deadline;
  answersBefore: Deadline;
};

export const turnOfARowOperation = (
  builder: RowTemplates,
  arrivedAt: number = Date.now(),
  buildsARow = false
): TurnOfARowOperation => ({
  answersBefore: deadlineIn(
    buildsARow ? ROW_ADD_ANSWER_TOLD_WITHIN_MS : ROW_ANSWER_TOLD_WITHIN_MS,
    arrivedAt
  ),
  builder,
  mutatesBefore: deadlineIn(
    buildsARow ? ROW_ADD_TIME_LIMIT_MS : ROW_OPERATION_TIME_LIMIT_MS,
    arrivedAt
  ),
});

type HeldRows = {
  formPath: string;
  steps: readonly FieldStep[];
  rows: readonly Row[];
  config: RowsFieldConfig;
  canUpdate: boolean;
  offeredBlocks: readonly PlainObject[];
};

export const NEW_ROW_CHECK_MS = 20;

const ROW_IS_GONE = -1;

const DONE: VeRowOperationAnswer = { ok: true };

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

const formPathOfKeyedRows = ({ key, path }: VeRowsField, formState: FormState): string => {
  if (key === undefined) return path;
  const formPath = formPathOfKey({ key, path }, formState);
  const isWholePath =
    formPath.split(FIELD_PATH_SEPARATOR).length === path.split(FIELD_PATH_SEPARATOR).length;
  return isWholePath ? formPath : "";
};

const formPathOfRows = (
  field: VeRowsField,
  rowId: string | undefined,
  formState: FormState
): string | null => {
  const holdsTheRow = (formPath: string): boolean => {
    const rows = formState[formPath]?.rows;
    return rows !== undefined && (rowId === undefined || idsOf(rows).includes(rowId));
  };
  const path = rowId === undefined ? formPathOfKeyedRows(field, formState) : field.path;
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

const slugOf = ({ slug }: PlainObject): string => (typeof slug === "string" ? slug : "");

const blocksOfferedIn = (
  { blocks }: RowsFieldConfig,
  blocksFilterOptions: readonly string[] | undefined
): readonly PlainObject[] =>
  Array.isArray(blocksFilterOptions)
    ? blocks.filter((block) => blocksFilterOptions.includes(slugOf(block)))
    : blocks;

const heldRowsAt = (form: RowsForm, formPath: string | null): HeldRows | null => {
  if (!form.entity || formPath === null) return null;
  const formState = form.readFormState();
  const config = rowsFieldConfigAt(form.entity, formPath, formState, form.referencedBlocks);
  if (!config) return null;
  const steps = stepsOf(formPath, formState);
  return {
    canUpdate: mayUpdateFieldAt(form.permissions, steps),
    config,
    formPath,
    steps,
    offeredBlocks: blocksOfferedIn(config, formState[formPath]?.blocksFilterOptions),
    rows: formState[formPath]?.rows ?? [],
  };
};

const heldRowsOf = (
  form: RowsForm,
  field: VeRowsField,
  rowId: string | undefined
): HeldRows | null => heldRowsAt(form, formPathOfRows(field, rowId, form.readFormState()));

const mayChange = ({ isDisabled }: RowsForm, { canUpdate, config }: HeldRows): boolean =>
  canUpdate && !config.readOnly && !isDisabled;

const textIn = (label: unknown, languages: readonly string[]): string | undefined => {
  if (typeof label === "string") return label;
  if (!isPlainObject(label)) return undefined;
  const texts = [...languages.map((language) => label[language]), ...Object.values(label)];
  return texts.find((text): text is string => typeof text === "string" && text !== "");
};

const urlInTheAdmin = (url: string): string => {
  try {
    return new URL(url, window.location.href).href;
  } catch {
    return url;
  }
};

const thumbnailOf = ({ admin, imageAltText, imageURL }: PlainObject) => {
  const images = isPlainObject(admin) && isPlainObject(admin.images) ? admin.images : {};
  const { thumbnail } = images;
  if (typeof thumbnail === "string") return { alt: imageAltText, url: thumbnail };
  return isPlainObject(thumbnail) ? thumbnail : { alt: imageAltText, url: imageURL };
};

const groupOf = ({ admin }: PlainObject): unknown =>
  isPlainObject(admin) ? admin.group : undefined;

const blockOptionOf = (block: PlainObject, languages: readonly string[]): VeBlockOption => {
  const { alt, url } = thumbnailOf(block);
  const labels = isPlainObject(block.labels) ? block.labels : {};
  const group = textIn(groupOf(block), languages);
  return {
    label: textIn(labels.singular, languages) ?? slugOf(block),
    slug: slugOf(block),
    ...(group !== undefined && { group }),
    ...(typeof url === "string" && url !== "" && { imageURL: urlInTheAdmin(url) }),
    ...(typeof alt === "string" && alt !== "" && { imageAltText: alt }),
  };
};

export const rowOptionsOf = (
  form: RowsForm,
  field: VeRowsField,
  rowId?: string
): VeRowOptions | null => {
  const held = isOfAnotherLocale(field, form) ? null : heldRowsOf(form, field, rowId);
  if (!held) return null;
  const { canUpdate, config, rows } = held;
  return {
    addsRows: true,
    blocks: held.offeredBlocks.map((block) => blockOptionOf(block, form.languages)),
    canUpdate: canUpdate && !form.isDisabled,
    isSortable: config.isSortable,
    kind: config.kind,
    maxRows: config.maxRows,
    minRows: config.minRows,
    readOnly: config.readOnly,
    rowIds: idsOf(rows),
    ...visibilityOfRows(form, held),
  };
};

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

const newRowAt = async (
  form: RowsForm,
  { formPath, rows }: HeldRows,
  rowIndex: number,
  { answersBefore }: TurnOfARowOperation
): Promise<string | undefined> => {
  const knownIds = idsOf(rows);
  for (;;) {
    const row = form.readFormState()[formPath]?.rows?.[rowIndex];
    const newRowId = row && !knownIds.includes(String(row.id)) ? String(row.id) : undefined;
    if (newRowId !== undefined || isPast(answersBefore)) return newRowId;
    await (form.untilRendered ?? waitFor)(NEW_ROW_CHECK_MS);
  }
};

const isFull = ({ config, rows }: HeldRows): boolean =>
  Boolean(config.maxRows) && rows.length >= (config.maxRows ?? 0);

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

const giveTheCopyItsOwnNodeIds = (form: RowsForm, { formPath }: HeldRows, rowIndex: number) => {
  const prefix = pathOf([formPath, String(rowIndex), ""]);
  for (const [path, { value }] of Object.entries(form.readFormState())) {
    if (path.startsWith(prefix) && isRichText(value)) {
      form.actions.set({ path, value: withFreshNodeIds(value) });
    }
  }
};

const duplicate = async (
  form: RowsForm,
  held: HeldRows,
  rowIndex: number,
  turn: TurnOfARowOperation
): Promise<VeRowOperationAnswer> => {
  if (isFull(held)) return refusedRows(ROW_LIMIT_REACHED);
  form.actions.duplicate({ path: held.formPath, rowIndex });
  const newRowId = await newRowAt(form, held, rowIndex + 1, turn);
  if (newRowId !== undefined) giveTheCopyItsOwnNodeIds(form, held, rowIndex + 1);
  return { ok: true, ...(newRowId !== undefined && { newRowId }) };
};

const remove = (form: RowsForm, held: HeldRows, rowIndex: number): VeRowOperationAnswer => {
  if (held.rows.length <= held.config.minRows) return refusedRows(ROW_LIMIT_REACHED);
  const restoreToken = form.removedRows.keep(removedRowOf(form, held, rowIndex));
  form.actions.remove({ path: held.formPath, rowIndex });
  return { ok: true, restoreToken };
};

const indexBeside = ({ rows }: HeldRows, { beside, side }: VeRowPlace): number | null => {
  if (beside === null) return rows.length === 0 ? 0 : null;
  const besideIndex = idsOf(rows).indexOf(beside);
  if (besideIndex === ROW_IS_GONE) return null;
  return side === "before" ? besideIndex : besideIndex + 1;
};

const takesBlock = (
  { kind }: RowsFieldConfig,
  blocks: readonly PlainObject[],
  blockType: string | undefined
): boolean =>
  kind === "array" ? blockType === undefined : blocks.map(slugOf).includes(blockType ?? "");

type AddedRow = Extract<VeRowOperation, { type: "add" }>;

type PlaceOfANewRow = { held: HeldRows; rowIndex: number };

type Refused = { refused: VeRowOperationAnswer };

const refusing = (refusal: VeRowRefusal): Refused => ({ refused: refusedRows(refusal) });

const placeOfANewRow = (
  form: RowsForm,
  field: VeRowsField,
  operation: AddedRow
): PlaceOfANewRow | Refused => {
  const held = heldRowsOf(form, field, operation.beside ?? undefined);
  if (!held) return refusing(ROWS_CHANGED);
  if (!mayChange(form, held)) return refusing(ROWS_NOT_EDITABLE);
  if (!takesBlock(held.config, held.offeredBlocks, operation.blockType)) {
    return refusing(ROWS_NOT_EDITABLE);
  }
  const rowIndex = indexBeside(held, operation);
  if (rowIndex === null) return refusing(ROWS_CHANGED);
  return isFull(held) ? refusing(ROW_LIMIT_REACHED) : { held, rowIndex };
};

const NOTHING_HELD_YET = {};

const schemaPathOfARow = ({ schemaPath }: RowsFieldConfig, blockType: string | undefined) =>
  blockType === undefined ? schemaPath : pathOf([schemaPath, blockType]);

type BuiltRow = { subFieldState: FormState };

type DataOfARow = { data: Record<string, unknown> };

const dataOfANewRow = async (
  builder: RowTemplates,
  field: VeRowsField,
  { blockType, templateId }: VeNewRow,
  signal?: AbortSignal
): Promise<DataOfARow | Refused> => {
  if (templateId === undefined) return { data: NOTHING_HELD_YET };
  if (blockType === undefined) return refusing(ROWS_NOT_EDITABLE);
  const template = await builder.dataOf(field, templateId, signal);
  if (!template) return refusing(ROW_OPERATION_FAILED);
  return template.blockType === blockType ? { data: template.data } : refusing(ROWS_NOT_EDITABLE);
};

const builtStateOf = async (
  builder: RowTemplates,
  field: VeRowsField,
  config: RowsFieldConfig,
  row: VeNewRow,
  signal?: AbortSignal
): Promise<StateOfARow | Refused> => {
  const asked = await dataOfANewRow(builder, field, row, signal);
  if ("refused" in asked) return asked;
  if (signal?.aborted) return refusing(ROWS_STILL_LOADING);
  const schemaPath = schemaPathOfARow(config, row.blockType);
  return { state: await builder.stateOf(schemaPath, asked.data, signal) };
};

const preparedKeyOf = (form: RowsForm, config: RowsFieldConfig, row: VeNewRow): string =>
  JSON.stringify([
    form.document.locale ?? null,
    schemaPathOfARow(config, row.blockType),
    row.templateId ?? null,
  ]);

const isReady = (built: StateOfARow | Refused | null | undefined): built is StateOfARow =>
  Boolean(built && "state" in built && built.state);

export const prepareANewRow = (
  form: RowsForm,
  field: VeRowsField,
  row: VeNewRow,
  builder: RowTemplates
): void => {
  const { prepared } = builder;
  const held = isOfAnotherLocale(field, form) ? null : heldRowsOf(form, field, undefined);
  if (!prepared || !held || !mayChange(form, held)) return;
  if (!takesBlock(held.config, held.offeredBlocks, row.blockType)) return;
  prepared.prepare(preparedKeyOf(form, held.config, row), () =>
    builtStateOf(builder, field, held.config, row)
  );
};

const stateOfANewRowFor = async (
  form: RowsForm,
  turn: TurnOfARowOperation,
  field: VeRowsField,
  { config }: HeldRows,
  operation: AddedRow
): Promise<BuiltRow | Refused> => {
  const prepared = turn.builder.prepared?.take(preparedKeyOf(form, config, operation));
  try {
    const built = await withinDeadline(async (signal): Promise<StateOfARow | Refused> => {
      const ready = await prepared?.catch(() => null);
      if (isReady(ready)) return ready;
      return builtStateOf(turn.builder, field, config, operation, signal);
    }, turn.mutatesBefore);
    if (built === TIMED_OUT) return refusing(ROWS_STILL_LOADING);
    if ("refused" in built) return built;
    return built.state
      ? { subFieldState: stateOfANewRow(built.state) }
      : refusing(ROW_OPERATION_FAILED);
  } catch {
    return refusing(ROW_OPERATION_FAILED);
  }
};

const add = async (
  form: RowsForm,
  field: VeRowsField,
  operation: AddedRow,
  turn: TurnOfARowOperation
): Promise<VeRowOperationAnswer> => {
  const asked = placeOfANewRow(form, field, operation);
  if ("refused" in asked) return asked.refused;
  const built = await stateOfANewRowFor(form, turn, field, asked.held, operation);
  if ("refused" in built) return built.refused;
  if (!(await haveRowsSettled(form, turn.mutatesBefore))) return refusedRows(ROWS_STILL_LOADING);
  const place = placeOfANewRow(form, field, operation);
  if ("refused" in place) return place.refused;
  const { held, rowIndex } = place;
  form.actions.add({
    path: held.formPath,
    rowIndex,
    schemaPath: held.config.schemaPath,
    subFieldState: built.subFieldState,
    ...(operation.blockType !== undefined && { blockType: operation.blockType }),
  });
  const newRowId = await newRowAt(form, held, rowIndex, turn);
  return { ok: true, ...(newRowId !== undefined && { newRowId }) };
};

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
  if (!takesBlock(held.config, held.config.blocks, removed.blockType)) {
    return refusedRows(ROWS_CHANGED);
  }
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
  operation: VeRowOperation,
  turn: TurnOfARowOperation
): Promise<VeRowOperationAnswer> {
  if (isOfAnotherLocale(field, form)) return refusedRows(ROWS_NOT_EDITABLE);
  if (!(await haveRowsSettled(form, turn.mutatesBefore))) return refusedRows(ROWS_STILL_LOADING);
  if (operation.type === "restore") return restore(form, operation.token);
  if (operation.type === "add") return add(form, field, operation, turn);
  const held = heldRowsOf(form, field, operation.rowId);
  if (!held) return refusedRows(ROWS_CHANGED);
  if (!mayChange(form, held)) return refusedRows(ROWS_NOT_EDITABLE);
  const rowIndex = idsOf(held.rows).indexOf(operation.rowId);
  if (rowIndex === ROW_IS_GONE) return refusedRows(ROWS_CHANGED);
  if (operation.type === "move") return move(form, held, rowIndex, operation.by);
  if (operation.type === "duplicate") return duplicate(form, held, rowIndex, turn);
  if (operation.type === "setVisibility") return showOrHide(form, held, rowIndex, operation.hidden);
  return remove(form, held, rowIndex);
}
