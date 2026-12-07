import type { VeRowOperationAnswer } from "../../shared/protocol.js";
import type { RowsRequest } from "./pageMessages.js";
import type { OpenDocumentForm } from "./useOpenDocumentForm.js";

import { VE_ROW_OPERATION_ANSWER_TYPE, VE_ROW_OPTIONS_ANSWER_TYPE } from "../../shared/protocol.js";
import { NO_ROW_ANSWER, refusedRows, ROWS_NOT_EDITABLE } from "../../shared/rowOperation.js";
import type { FormState } from "payload";

import type { VeRowOperation, VeRowsField } from "../../shared/protocol.js";
import type { RowTemplates, TurnOfARowOperation } from "./rowOperation.js";
import type { UnsavedRowOperation, UnsavedRowOperations } from "./unsavedRowOperations.js";

import { operateOnRows, rowOptionsOf, turnOfARowOperation } from "./rowOperation.js";
import { hasFormRendered } from "./settlingRows.js";

const NO_FORM_STATE: FormState = {};

const answerOfOperation = async (
  request: Extract<RowsRequest, { operation: unknown }>,
  form: OpenDocumentForm,
  turn: TurnOfARowOperation
): Promise<VeRowOperationAnswer> => {
  const rows = request.isOfTheForm ? form.rows() : null;
  if (!rows || !request.operation) return refusedRows(ROWS_NOT_EDITABLE);
  try {
    return await operateOnRows(rows, request.field, request.operation, turn);
  } catch {
    return NO_ROW_ANSWER;
  }
};

const operateInTurn = async (
  request: Extract<RowsRequest, { operation: unknown }>,
  form: OpenDocumentForm,
  turn: TurnOfARowOperation,
  unsaved: UnsavedRowOperations
) => {
  const tellAnswer = (answer: VeRowOperationAnswer) =>
    form.tell({ ...answer, requestId: request.requestId, type: VE_ROW_OPERATION_ANSWER_TYPE });
  const readFormState = () => form.rows()?.readFormState() ?? NO_FORM_STATE;
  const before = readFormState();
  try {
    const answer = await answerOfOperation(request, form, turn);
    tellAnswer(answer);
    if (!answer.ok || !request.operation) return;
    unsaved.applied(request.field, request.operation, answer);
    await hasFormRendered(readFormState, before, form.turns().untilRendered);
  } catch {
    tellAnswer(NO_ROW_ANSWER);
  }
};

const takeBackInTurn = async (
  form: OpenDocumentForm,
  field: VeRowsField,
  inverse: VeRowOperation,
  builder: RowTemplates
): Promise<boolean> => {
  const rows = form.rows();
  if (!rows) return false;
  const before = rows.readFormState();
  try {
    const answer = await operateOnRows(rows, field, inverse, turnOfARowOperation(builder));
    if (answer.ok) {
      await hasFormRendered(() => rows.readFormState(), before, form.turns().untilRendered);
    }
    return answer.ok;
  } catch {
    return false;
  }
};

export async function takeBackUnsavedRows(
  unsaved: readonly UnsavedRowOperation[],
  form: OpenDocumentForm,
  builder: RowTemplates
): Promise<void> {
  for (const { field, inverse } of unsaved) {
    if (!inverse) return;
    const isTakenBack = await form
      .turns()
      .inTurn(() => takeBackInTurn(form, field, inverse, builder));
    if (!isTakenBack) return;
  }
}

export async function answerRowsRequest(
  request: RowsRequest,
  form: OpenDocumentForm,
  builder: RowTemplates,
  unsaved: UnsavedRowOperations
): Promise<void> {
  if ("operation" in request) {
    const turn = turnOfARowOperation(builder, Date.now(), request.operation?.type === "add");
    await form.turns().inTurn(() => operateInTurn(request, form, turn, unsaved));
    return;
  }
  const rows = request.isOfTheForm ? form.rows() : null;
  form.tell({
    options: rows && rowOptionsOf(rows, request.field, request.rowId),
    requestId: request.requestId,
    type: VE_ROW_OPTIONS_ANSWER_TYPE,
  });
}
