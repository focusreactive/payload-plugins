import type { PlainObject } from "./plainObject.js";
import type {
  VeBlockOption,
  VeBlockTemplateOption,
  VeDocument,
  VeRowOperation,
  VeRowOperationAnswer,
  VeRowOptions,
  VeRowPlace,
  VeRowRefusal,
  VeRowsField,
} from "./protocol.js";

import { FIELD_PATH_SEPARATOR, isRowIndex } from "./fieldKey.js";
import { isPlainObject } from "./plainObject.js";
import { VE_ROW_REFUSALS } from "./protocol.js";
import { documentAddressOf, isVeDocument, veDocumentOf } from "./veDocument.js";

export const ROWS_CHANGED: VeRowRefusal = "changed";

export const ROW_LIMIT_REACHED: VeRowRefusal = "limit";

export const ROWS_STILL_LOADING: VeRowRefusal = "busy";

export const ROW_AT_THE_EDGE: VeRowRefusal = "edge";

export const ROWS_NOT_EDITABLE: VeRowRefusal = "not-editable";

export const ROW_OPERATION_FAILED: VeRowRefusal = "failed";

export const NO_ROW_ANSWER: VeRowOperationAnswer = { ok: false, refusal: ROW_OPERATION_FAILED };

export const NO_INVERSE = null;

export const inverseOf = (
  operation: VeRowOperation,
  { newRowId, restoreToken }: VeRowOperationAnswer
): VeRowOperation | null => {
  if (operation.type === "move") {
    return { by: operation.by === 1 ? -1 : 1, rowId: operation.rowId, type: "move" };
  }
  if (operation.type === "setVisibility") return { ...operation, hidden: !operation.hidden };
  if (operation.type === "remove") {
    return restoreToken === undefined ? NO_INVERSE : { token: restoreToken, type: "restore" };
  }
  return newRowId === undefined ? NO_INVERSE : { rowId: newRowId, type: "remove" };
};

export const refusedRows = (refusal: VeRowRefusal): VeRowOperationAnswer => ({
  ok: false,
  refusal,
});

export const rowAddressOf = (field: VeDocument & { path: string }, rowId: string): string =>
  JSON.stringify([documentAddressOf(field), field.path, rowId]);

export const rowsFieldAddressOf = (field: VeDocument & { path: string }): string =>
  JSON.stringify([documentAddressOf(field), field.path]);

export const shapeOfRowsPath = (path: string): string =>
  path
    .split(FIELD_PATH_SEPARATOR)
    .filter((segment) => !isRowIndex(segment))
    .join(FIELD_PATH_SEPARATOR);

export const readRowsField = (data: unknown): VeRowsField | null => {
  if (!isPlainObject(data) || !isVeDocument(data)) return null;
  const { key, locale, path } = data;
  if (typeof path !== "string" || path === "") return null;
  if (locale !== undefined && typeof locale !== "string") return null;
  if (key !== undefined && typeof key !== "string") return null;
  return {
    ...veDocumentOf(data),
    path,
    ...(key !== undefined && { key }),
    ...(locale !== undefined && { locale }),
  };
};

const readRowPlace = ({ beside, side }: PlainObject): VeRowPlace | null => {
  if (beside !== null && typeof beside !== "string") return null;
  return side === "before" || side === "after" ? { beside, side } : null;
};

const readAddedRow = (data: PlainObject): VeRowOperation | null => {
  const place = readRowPlace(data);
  const { blockType, templateId } = data;
  if (!place) return null;
  if (blockType !== undefined && typeof blockType !== "string") return null;
  if (templateId !== undefined && typeof templateId !== "string") return null;
  return {
    ...place,
    type: "add",
    ...(blockType !== undefined && { blockType }),
    ...(templateId !== undefined && { templateId }),
  };
};

export const readRowOperation = (data: unknown): VeRowOperation | null => {
  if (!isPlainObject(data)) return null;
  if (data.type === "add") return readAddedRow(data);
  if (data.type === "restore") {
    return typeof data.token === "string" ? { token: data.token, type: "restore" } : null;
  }
  const { by, hidden, rowId, type } = data;
  if (typeof rowId !== "string" || rowId === "") return null;
  if (type === "move") return by === 1 || by === -1 ? { by, rowId, type } : null;
  if (type === "duplicate" || type === "remove") return { rowId, type };
  if (type === "setVisibility") return typeof hidden === "boolean" ? { hidden, rowId, type } : null;
  return null;
};

const readRowRefusal = (refusal: unknown): VeRowRefusal =>
  VE_ROW_REFUSALS.find((known) => known === refusal) ?? ROW_OPERATION_FAILED;

export const readRowOperationAnswer = (data: unknown): VeRowOperationAnswer => {
  if (!isPlainObject(data)) return NO_ROW_ANSWER;
  if (data.ok !== true) return refusedRows(readRowRefusal(data.refusal));
  return {
    ok: true,
    ...(typeof data.newRowId === "string" && { newRowId: data.newRowId }),
    ...(typeof data.restoreToken === "string" && { restoreToken: data.restoreToken }),
    ...(data.cannotBeUndone === true && { cannotBeUndone: true as const }),
    ...(data.inOneLocaleOnly === true && { inOneLocaleOnly: true }),
  };
};

const readBlockTemplateOption = (template: unknown): VeBlockTemplateOption[] => {
  if (!isPlainObject(template)) return [];
  const { blockType, id, imageAltText, imageURL, label } = template;
  if (typeof id !== "string" || typeof blockType !== "string") return [];
  return [
    {
      blockType,
      id,
      label: typeof label === "string" && label !== "" ? label : id,
      ...(typeof imageURL === "string" && { imageURL }),
      ...(typeof imageAltText === "string" && { imageAltText }),
    },
  ];
};

export const readBlockTemplateOptions = (answer: unknown): VeBlockTemplateOption[] => {
  const templates = isPlainObject(answer) ? answer.templates : null;
  return Array.isArray(templates) ? templates.flatMap(readBlockTemplateOption) : [];
};

const isListOfStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === "string");

const readBlockOption = (block: unknown): VeBlockOption[] => {
  if (!isPlainObject(block) || typeof block.slug !== "string") return [];
  const { group, imageAltText, imageURL, label, slug } = block;
  return [
    {
      label: typeof label === "string" && label !== "" ? label : slug,
      slug,
      ...(typeof imageURL === "string" && { imageURL }),
      ...(typeof imageAltText === "string" && { imageAltText }),
      ...(typeof group === "string" && group !== "" && { group }),
    },
  ];
};

export const readRowOptions = (data: unknown): VeRowOptions | null => {
  if (!isPlainObject(data)) return null;
  const { addsRows, blocks, canUpdate, isSortable, kind, maxRows, minRows, readOnly, rowIds } =
    data;
  const rowsNamedIn = (ids: unknown): string[] =>
    isListOfStrings(ids) && isListOfStrings(rowIds) ? ids.filter((id) => rowIds.includes(id)) : [];
  if (kind !== "blocks" && kind !== "array") return null;
  if (!isListOfStrings(rowIds) || typeof minRows !== "number") return null;
  if (maxRows !== null && typeof maxRows !== "number") return null;
  return {
    addsRows: addsRows === true,
    blocks: Array.isArray(blocks) ? blocks.flatMap(readBlockOption) : [],
    canUpdate: canUpdate === true,
    hidableRowIds: rowsNamedIn(data.hidableRowIds),
    hiddenRowIds: rowsNamedIn(data.hiddenRowIds),
    isSortable: isSortable !== false,
    kind,
    maxRows,
    minRows,
    readOnly: readOnly === true,
    rowIds,
  };
};
