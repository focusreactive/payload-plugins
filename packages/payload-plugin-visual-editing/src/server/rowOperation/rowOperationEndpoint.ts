import type { Endpoint } from "payload";

import type { PlainObject } from "../../shared/plainObject.js";
import type {
  VeEditedField,
  VeRowOperation,
  VeRowOperationAnswer,
  VeRowsField,
} from "../../shared/protocol.js";
import type { RowWrite, RowWriteResult } from "../../shared/rowWrite.js";
import type { DraftField, SignedInRequest } from "../fieldEdit/draftField.js";
import type { BlockTemplates } from "../rowTemplates/blockTemplates.js";
import type { StoredRows } from "./storedRows.js";

import { isPlainObject } from "../../shared/plainObject.js";
import { VE_ROW_OPERATION_PATH } from "../../shared/protocol.js";
import { newRowId } from "../../shared/rowId.js";
import {
  readRowOperation,
  readRowsField,
  ROWS_CHANGED,
  ROWS_NOT_EDITABLE,
  rowsFieldAddressOf,
} from "../../shared/rowOperation.js";
import { applyRowOperation, rowWriteOf } from "../../shared/rowWrite.js";
import {
  DOCUMENT_NOT_UPDATABLE,
  draftFieldEndpoint,
  FIELD_CHANGED_SINCE_SHOWN,
  FIELD_NOT_EDITABLE,
} from "../fieldEdit/draftField.js";
import { templatesFor } from "../rowTemplates/blockTemplatesEndpoint.js";
import { readRemovedRow, RESTORE_TOKEN_TTL_MS, signRemovedRow } from "./restoreToken.js";
import { rowsOfTheUser } from "./rowsOfTheUser.js";
import { storedRowsAt, topLevelValueWith } from "./storedRows.js";

export type RowEndpointOptions = {
  blockTemplates: BlockTemplates | undefined;
  rowVisibilityField: string | undefined;
};

type AskedRowOperation = VeEditedField & {
  rowsField: VeRowsField;
  operation: VeRowOperation;
  base?: string[];
};

type RowsAnswer = VeRowOperationAnswer & { rowIds?: string[]; autosave?: boolean };

const NOT_WRITTEN = { refusal: ROWS_NOT_EDITABLE } as const;

const isListOfStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === "string");

const readAsked = (body: unknown): AskedRowOperation | null => {
  const rowsField = readRowsField(body);
  const operation = isPlainObject(body) ? readRowOperation(body.operation) : null;
  if (!rowsField || !operation || !isPlainObject(body)) return null;
  return {
    ...rowsField,
    key: rowsField.key ?? rowsField.path,
    operation,
    rowsField,
    ...(isListOfStrings(body.base) && { base: body.base }),
  };
};

export const referencedBlocksOf = ({ payload }: SignedInRequest): Record<string, unknown> =>
  Object.fromEntries((payload.config.blocks ?? []).map((block) => [block.slug, block]));

const placeOfTheField = ({ key, locale, path, ...document }: VeRowsField): string =>
  JSON.stringify([rowsFieldAddressOf({ ...document, path }), key ?? null, locale ?? null]);

const idsOf = (rows: readonly PlainObject[]): string[] => rows.map(({ id }) => String(id));

const isSameList = (one: readonly string[], other: readonly string[]): boolean =>
  one.length === other.length && one.every((id, index) => id === other[index]);

const writeOf = async (
  req: SignedInRequest,
  { operation, rowsField }: AskedRowOperation,
  { blockTemplates }: RowEndpointOptions
): Promise<RowWrite | typeof NOT_WRITTEN | { refusal: typeof ROWS_CHANGED }> => {
  if (operation.type === "restore") {
    const removed = readRemovedRow(operation.token, req.payload.secret);
    const isOfThisField = removed?.field === placeOfTheField(rowsField);
    return removed && isOfThisField
      ? { after: removed.after, row: removed.row, type: "restore" }
      : { refusal: ROWS_CHANGED };
  }
  if (operation.type !== "add" || operation.templateId === undefined) return rowWriteOf(operation);
  const { templateId } = operation;
  const templates = await templatesFor(req, rowsField, blockTemplates, templateId);
  const template = templates.find(({ id }) => id === templateId);
  if (!template || template.blockType !== operation.blockType) return NOT_WRITTEN;
  return rowWriteOf(operation, template.data);
};

const holdsWhatWasWritten = (
  saved: StoredRows | null,
  written: Extract<RowWriteResult, { rows: unknown }>,
  write: RowWrite,
  visibilityField: string | undefined
): boolean => {
  if (!saved || !isSameList(idsOf(saved.rows), idsOf(written.rows))) return false;
  if (write.type !== "setVisibility" || visibilityField === undefined) return true;
  const row = saved.rows.find(({ id }) => String(id) === write.rowId);
  return Boolean(row?.[visibilityField]) === write.hidden;
};

const answerOf = async (
  field: DraftField,
  asked: AskedRowOperation,
  req: SignedInRequest,
  options: RowEndpointOptions
) => {
  const visibilityField = options.rowVisibilityField ?? null;
  const heldIn = (stored: unknown) =>
    storedRowsAt(
      field.document.schemaFields(),
      stored,
      asked.rowsField,
      referencedBlocksOf(req),
      visibilityField
    );
  const stored = await field.readStored();
  const found = heldIn(stored);
  if (!found || found.readOnly) return FIELD_NOT_EDITABLE;
  if (!(await field.document.mayUpdate(req))) return DOCUMENT_NOT_UPDATABLE;
  const held = await rowsOfTheUser(found, { data: stored, id: asked.docId, req });
  if (!held.mayUpdateTheField) return FIELD_NOT_EDITABLE;
  if (asked.base && !isSameList(asked.base, idsOf(held.rows))) return FIELD_CHANGED_SINCE_SHOWN;

  const write = await writeOf(req, asked, options);
  const written =
    "refusal" in write
      ? write
      : applyRowOperation(held.rows, held.field, write, { newId: newRowId });
  if ("refusal" in written) {
    if (written.refusal === ROWS_CHANGED) return FIELD_CHANGED_SINCE_SHOWN;
    if (written.refusal === ROWS_NOT_EDITABLE) return FIELD_NOT_EDITABLE;
    const refusedByALimit: RowsAnswer = { ok: false, refusal: written.refusal };
    return refusedByALimit;
  }

  await field.save({ [held.topLevelName]: topLevelValueWith(stored, held, written.rows) });
  const saved = heldIn(await field.readStored());
  if (
    !("type" in write) ||
    !holdsWhatWasWritten(saved, written, write, options.rowVisibilityField)
  ) {
    return FIELD_NOT_EDITABLE;
  }
  const { newRowId: addedRowId, removed } = written;
  const restoreToken =
    removed &&
    signRemovedRow(
      {
        ...removed,
        expiresAt: Date.now() + RESTORE_TOKEN_TTL_MS,
        field: placeOfTheField(asked.rowsField),
      },
      req.payload.secret
    );
  const answer: RowsAnswer = {
    autosave: field.autosave,
    ok: true,
    rowIds: idsOf(written.rows),
    ...(addedRowId !== undefined && { newRowId: addedRowId }),
    ...(restoreToken && { restoreToken }),
    ...(removed && !restoreToken && { cannotBeUndone: true }),
  };
  return answer;
};

export const rowOperationEndpoint = (options: RowEndpointOptions): Endpoint =>
  draftFieldEndpoint({
    answer: (field, asked: AskedRowOperation, req) => answerOf(field, asked, req, options),
    inTurnPerDocument: true,
    path: VE_ROW_OPERATION_PATH,
    readAsked,
    refusedAnswer: { ok: false },
  });
