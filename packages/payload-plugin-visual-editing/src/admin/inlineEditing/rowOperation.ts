import type { FormState, Row, SanitizedDocumentPermissions } from "payload";

import type { ReferencedBlocks, SchemaField } from "../../shared/editableSchema/schemaOfFields.js";
import type { FieldStep } from "../../shared/fieldKey.js";
import type {
  VeBlockOption,
  VeBlockTemplateData,
  VeLiveDocument,
  VeRowOperation,
  VeRowOperationAnswer,
  VeRowOptions,
  VeRowPlace,
  VeRowRefusal,
  VeRowsField,
} from "../../shared/protocol.js";
import type { PlainObject } from "../../shared/plainObject.js";
import type { RemovedRow, RemovedRows } from "./removedRows.js";
import type { RowsFieldConfig } from "./rowsFieldConfig.js";

import { FIELD_PATH_SEPARATOR, isRowIndex, pathOf } from "../../shared/fieldKey.js";
import {
  refusedRows,
  ROW_OPERATION_FAILED,
  ROW_AT_THE_EDGE,
  ROW_LIMIT_REACHED,
  ROWS_CHANGED,
  ROWS_NOT_EDITABLE,
  shapeOfRowsPath,
} from "../../shared/rowOperation.js";
import { isPlainObject } from "../../shared/plainObject.js";
import { documentAddressOf } from "../../shared/veDocument.js";
import { formPathOfKey } from "../openField/formPathOfKey.js";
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
    subFieldState?: FormState;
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
  removedRows: RemovedRows;
  languages: readonly string[];
};

export type RowTemplates = {
  dataOf(field: VeRowsField, templateId: string): Promise<VeBlockTemplateData | null>;
  stateOf(schemaPath: string, data: Record<string, unknown>): Promise<FormState | null>;
};

type HeldRows = {
  formPath: string;
  rows: readonly Row[];
  config: RowsFieldConfig;
  canUpdate: boolean;
  offeredBlocks: readonly PlainObject[];
};

export const NEW_ROW_TIME_LIMIT_MS = 2000;

export const NEW_ROW_CHECK_MS = 20;

const ROW_IS_GONE = -1;

const ROW_ID_FIELD = "id";

const ROW_ID_BYTES = 12;

const HEX = 16;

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
  return {
    canUpdate: mayUpdateFieldAt(form.permissions, stepsOf(formPath, formState)),
    config,
    formPath,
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

const blockOptionOf = (block: PlainObject, languages: readonly string[]): VeBlockOption => {
  const { alt, url } = thumbnailOf(block);
  const labels = isPlainObject(block.labels) ? block.labels : {};
  return {
    label: textIn(labels.singular, languages) ?? slugOf(block),
    slug: slugOf(block),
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
  { formPath, rows }: HeldRows,
  rowIndex: number
): RemovedRow => {
  const formState = form.readFormState();
  const before = rows[rowIndex - 1];
  const after = rows[rowIndex + 1];
  const { blockType, id } = rows[rowIndex] ?? {};
  return {
    beside: String(before?.id ?? after?.id ?? "") || null,
    formOf: formOf(form),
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
  rowIndex: number
): Promise<string | undefined> => {
  const knownIds = idsOf(rows);
  const startedAt = Date.now();
  for (;;) {
    const row = form.readFormState()[formPath]?.rows?.[rowIndex];
    const newRowId = row && !knownIds.includes(String(row.id)) ? String(row.id) : undefined;
    if (newRowId !== undefined || Date.now() - startedAt >= NEW_ROW_TIME_LIMIT_MS) return newRowId;
    await waitFor(NEW_ROW_CHECK_MS);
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

const duplicate = async (
  form: RowsForm,
  held: HeldRows,
  rowIndex: number
): Promise<VeRowOperationAnswer> => {
  if (isFull(held)) return refusedRows(ROW_LIMIT_REACHED);
  form.actions.duplicate({ path: held.formPath, rowIndex });
  const newRowId = await newRowAt(form, held, rowIndex + 1);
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

type Refused = { refused: VeRowOperationAnswer };

type PlaceOfANewRow = { held: HeldRows; rowIndex: number };

type StateOfANewRow = { subFieldState?: FormState };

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

const freshRowId = (): string =>
  [...crypto.getRandomValues(new Uint8Array(ROW_ID_BYTES))]
    .map((byte) => byte.toString(HEX).padStart(2, "0"))
    .join("");

const idOf = (id: string): FormState[string] => ({
  initialValue: id,
  passesCondition: true,
  valid: true,
  value: id,
});

const stateOfANewRow = (built: FormState): FormState => {
  const state: FormState = {};
  for (const [path, field] of Object.entries(built)) {
    if (path === ROW_ID_FIELD) continue;
    const kept = Object.entries(field).filter(([name]) => !RENDERED_STATE.has(name));
    state[path] = Object.fromEntries(kept);
  }
  for (const [path, field] of Object.entries(state)) {
    if (!field.rows) continue;
    field.rows = withoutWhatTheAdminRendered(field.rows).map((row, rowIndex) => {
      const id = freshRowId();
      state[[path, rowIndex, ROW_ID_FIELD].join(FIELD_PATH_SEPARATOR)] = idOf(id);
      return { ...row, id };
    });
  }
  return state;
};

const stateOfTemplate = async (
  templates: RowTemplates | null,
  field: VeRowsField,
  { config }: HeldRows,
  { blockType, templateId }: AddedRow
): Promise<StateOfANewRow | Refused> => {
  if (templateId === undefined) return {};
  if (!templates || blockType === undefined) return refusing(ROWS_NOT_EDITABLE);
  const template = await templates.dataOf(field, templateId);
  if (!template) return refusing(ROW_OPERATION_FAILED);
  if (template.blockType !== blockType) return refusing(ROWS_NOT_EDITABLE);
  const schemaPath = [config.schemaPath, blockType].join(FIELD_PATH_SEPARATOR);
  const built = await templates.stateOf(schemaPath, template.data);
  return built ? { subFieldState: stateOfANewRow(built) } : refusing(ROW_OPERATION_FAILED);
};

const add = async (
  form: RowsForm,
  field: VeRowsField,
  operation: AddedRow,
  templates: RowTemplates | null
): Promise<VeRowOperationAnswer> => {
  const asked = placeOfANewRow(form, field, operation);
  if ("refused" in asked) return asked.refused;
  const built = await stateOfTemplate(templates, field, asked.held, operation);
  if ("refused" in built) return built.refused;
  const place = built.subFieldState ? placeOfANewRow(form, field, operation) : asked;
  if ("refused" in place) return place.refused;
  const { held, rowIndex } = place;
  form.actions.add({
    path: held.formPath,
    rowIndex,
    schemaPath: held.config.schemaPath,
    ...(operation.blockType !== undefined && { blockType: operation.blockType }),
    ...(built.subFieldState && { subFieldState: built.subFieldState }),
  });
  const newRowId = await newRowAt(form, held, rowIndex);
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
  return { newRowId: removed.rowId, ok: true };
};

export async function operateOnRows(
  form: RowsForm,
  field: VeRowsField,
  operation: VeRowOperation,
  templates: RowTemplates | null = null
): Promise<VeRowOperationAnswer> {
  if (isOfAnotherLocale(field, form)) return refusedRows(ROWS_NOT_EDITABLE);
  if (operation.type === "restore") return restore(form, operation.token);
  if (operation.type === "setVisibility") return refusedRows(ROWS_NOT_EDITABLE);
  if (operation.type === "add") return add(form, field, operation, templates);
  const held = heldRowsOf(form, field, operation.rowId);
  if (!held) return refusedRows(ROWS_CHANGED);
  if (!mayChange(form, held)) return refusedRows(ROWS_NOT_EDITABLE);
  const rowIndex = idsOf(held.rows).indexOf(operation.rowId);
  if (rowIndex === ROW_IS_GONE) return refusedRows(ROWS_CHANGED);
  if (operation.type === "move") return move(form, held, rowIndex, operation.by);
  if (operation.type === "duplicate") return duplicate(form, held, rowIndex);
  return remove(form, held, rowIndex);
}
