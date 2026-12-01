import type { EndpointCaller } from "../../shared/endpointCaller.js";
import type { VeRowOperationAnswer, VeRowRefusal, VeRowsField } from "../../shared/protocol.js";
import type { RowExecutor } from "./rowExecutor.js";

import { isPlainObject } from "../../shared/plainObject.js";
import {
  VE_BLOCK_TEMPLATES_PATH,
  VE_ROW_OPERATION_PATH,
  VE_ROW_OPTIONS_PATH,
} from "../../shared/protocol.js";
import {
  readBlockTemplateOptions,
  readRowOperationAnswer,
  readRowOptions,
  refusedRows,
  ROW_OPERATION_FAILED,
  ROWS_CHANGED,
  ROWS_NOT_EDITABLE,
  rowsFieldAddressOf,
} from "../../shared/rowOperation.js";

const REFUSAL_OF_REASON: Readonly<Record<string, VeRowRefusal>> = {
  changed: ROWS_CHANGED,
  locked: ROWS_NOT_EDITABLE,
  "no-drafts": ROWS_NOT_EDITABLE,
  "not-editable": ROWS_NOT_EDITABLE,
  "signed-out": ROWS_NOT_EDITABLE,
};

const refusalIn = (answer: unknown): VeRowOperationAnswer => {
  if (!isPlainObject(answer)) return refusedRows(ROW_OPERATION_FAILED);
  if (typeof answer.refusal === "string") return readRowOperationAnswer(answer);
  return refusedRows(REFUSAL_OF_REASON[String(answer.reason)] ?? ROW_OPERATION_FAILED);
};

const rowIdsIn = (answer: unknown): string[] | null => {
  const rowIds = isPlainObject(answer) ? answer.rowIds : null;
  return Array.isArray(rowIds) && rowIds.every((id) => typeof id === "string") ? rowIds : null;
};

export function endpointRowExecutor(
  caller: EndpointCaller,
  afterAWrite: (field: VeRowsField) => void = () => undefined
): RowExecutor {
  const knownRows = new Map<string, string[]>();

  const remember = (field: VeRowsField, rowIds: string[] | null) => {
    if (rowIds) knownRows.set(rowsFieldAddressOf(field), rowIds);
    else knownRows.delete(rowsFieldAddressOf(field));
  };

  return {
    async operate(field, operation) {
      const base = knownRows.get(rowsFieldAddressOf(field));
      const { answer, ok } = await caller.post(VE_ROW_OPERATION_PATH, {
        ...field,
        operation,
        ...(base && { base }),
      });
      const isDone = ok && isPlainObject(answer) && answer.ok === true;
      remember(field, isDone ? rowIdsIn(answer) : null);
      if (isDone) afterAWrite(field);
      return isDone ? readRowOperationAnswer(answer) : refusalIn(answer);
    },
    savesADraft: true,
    async optionsOf(field) {
      const { answer, ok } = await caller.post(VE_ROW_OPTIONS_PATH, field);
      const options = ok && isPlainObject(answer) ? readRowOptions(answer.options) : null;
      remember(field, options?.rowIds ?? null);
      return options;
    },
    async templatesOf(field) {
      const { answer, ok } = await caller.post(VE_BLOCK_TEMPLATES_PATH, field);
      return ok ? readBlockTemplateOptions(answer) : null;
    },
  };
}
