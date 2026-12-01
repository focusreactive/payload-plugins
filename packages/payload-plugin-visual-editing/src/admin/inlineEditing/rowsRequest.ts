import type { VeRowOperationAnswer } from "../../shared/protocol.js";
import type { RowsRequest } from "./pageMessages.js";
import type { OpenDocumentForm } from "./useOpenDocumentForm.js";

import { VE_ROW_OPERATION_ANSWER_TYPE, VE_ROW_OPTIONS_ANSWER_TYPE } from "../../shared/protocol.js";
import { NO_ROW_ANSWER, refusedRows, ROWS_NOT_EDITABLE } from "../../shared/rowOperation.js";
import type { RowStateBuilder } from "./rowOperation.js";

import { operateOnRows, rowOptionsOf } from "./rowOperation.js";

const answerOfOperation = async (
  request: Extract<RowsRequest, { operation: unknown }>,
  form: OpenDocumentForm,
  builder: RowStateBuilder | null
): Promise<VeRowOperationAnswer> => {
  const rows = request.isOfTheForm ? form.rows() : null;
  if (!rows || !request.operation) return refusedRows(ROWS_NOT_EDITABLE);
  try {
    return await operateOnRows(rows, request.field, request.operation, builder);
  } catch {
    return NO_ROW_ANSWER;
  }
};

export async function answerRowsRequest(
  request: RowsRequest,
  form: OpenDocumentForm,
  builder: RowStateBuilder | null = null
): Promise<void> {
  const { requestId } = request;
  if ("operation" in request) {
    const tellAnswer = (answer: VeRowOperationAnswer) =>
      form.tell({ ...answer, requestId, type: VE_ROW_OPERATION_ANSWER_TYPE });
    try {
      tellAnswer(await answerOfOperation(request, form, builder));
    } catch {
      tellAnswer(NO_ROW_ANSWER);
    }
    return;
  }
  const rows = request.isOfTheForm ? form.rows() : null;
  form.tell({
    options: rows && rowOptionsOf(rows, request.field, request.rowId),
    requestId,
    type: VE_ROW_OPTIONS_ANSWER_TYPE,
  });
}
