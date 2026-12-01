import type {
  VeDocument,
  VeRowOperation,
  VeRowOperationAnswer,
  VeRowOptions,
  VeRowRefusal,
  VeRowsField,
} from "../../shared/protocol.js";
import type { StatusNotice } from "../inlineEditing/saveStatus.js";
import type { RowExecutor } from "./rowExecutor.js";

import { NO_ROW_ANSWER, ROWS_CHANGED } from "../../shared/rowOperation.js";

export type RowsDone = { field: VeRowsField; rowId: string | null };

export type RowOperationsDeps = {
  executorOf(document: VeDocument): RowExecutor | null;
  getLocale(): string | undefined;
  notify(notice: StatusNotice): void;
};

export interface RowOperations {
  isOfferedFor(document: VeDocument): boolean;
  optionsOf(field: VeDocument & { path: string }, rowId: string): Promise<VeRowOptions | null>;
  run(field: VeDocument & { path: string }, operation: VeRowOperation): Promise<boolean>;
  onDone(listener: (done: RowsDone) => void): () => void;
}

type OperationType = VeRowOperation["type"];

export const UNDO_LABEL = "Undo";

export const UNDONE_LABEL = "Undone";

export const DONE_LABELS: Record<OperationType, string> = {
  add: "Added",
  duplicate: "Duplicated",
  move: "Moved",
  remove: "Removed",
  restore: "Restored",
  setVisibility: "Visibility changed",
};

export const ROW_REFUSAL_LABELS: Record<VeRowRefusal, string> = {
  changed: "Changed elsewhere, reload the page",
  edge: "This row cannot move any further",
  failed: "Not done",
  limit: "The row limit of this field is reached",
  "not-editable": "These rows cannot be changed here",
};

const NO_INVERSE = null;

const affectedRowOf = (operation: VeRowOperation, answer: VeRowOperationAnswer): string | null => {
  if (operation.type === "remove") return null;
  if (operation.type === "move" || operation.type === "setVisibility") return operation.rowId;
  return answer.newRowId ?? null;
};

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

export function createRowOperations({
  executorOf,
  getLocale,
  notify,
}: RowOperationsDeps): RowOperations {
  const doneListeners = new Set<(done: RowsDone) => void>();

  const tellDone = (
    field: VeRowsField,
    operation: VeRowOperation,
    answer: VeRowOperationAnswer
  ) => {
    const done = { field, rowId: affectedRowOf(operation, answer) };
    for (const listener of doneListeners) listener(done);
  };

  const fieldInTheLocaleOfThePage = ({
    collectionSlug,
    docId,
    kind,
    path,
  }: VeDocument & { path: string }): VeRowsField => {
    const locale = getLocale();
    return {
      collectionSlug,
      kind,
      path,
      ...(docId !== undefined && { docId }),
      ...(locale !== undefined && { locale }),
    };
  };

  const operate = async (
    field: VeRowsField,
    operation: VeRowOperation
  ): Promise<VeRowOperationAnswer> => {
    try {
      return (await executorOf(field)?.operate(field, operation)) ?? NO_ROW_ANSWER;
    } catch {
      return NO_ROW_ANSWER;
    }
  };

  const tellRefusal = (refusal: VeRowRefusal = "failed") => {
    notify({
      asksToReload: refusal === ROWS_CHANGED,
      hasFailed: true,
      label: ROW_REFUSAL_LABELS[refusal],
    });
  };

  const undo = async (field: VeRowsField, inverse: VeRowOperation) => {
    const answer = await operate(field, inverse);
    if (!answer.ok) {
      tellRefusal(answer.refusal);
      return;
    }
    notify({ label: UNDONE_LABEL });
    tellDone(field, inverse, answer);
  };

  return {
    isOfferedFor: (document) => executorOf(document) !== null,
    onDone(listener) {
      doneListeners.add(listener);
      return () => {
        doneListeners.delete(listener);
      };
    },
    async optionsOf(row, rowId) {
      const field = fieldInTheLocaleOfThePage(row);
      try {
        return (await executorOf(field)?.optionsOf(field, rowId)) ?? null;
      } catch {
        return null;
      }
    },
    async run(row, operation) {
      const field = fieldInTheLocaleOfThePage(row);
      const answer = await operate(field, operation);
      if (!answer.ok) {
        tellRefusal(answer.refusal);
        return false;
      }
      const inverse = inverseOf(operation, answer);
      notify({
        label: DONE_LABELS[operation.type],
        ...(inverse && { action: { label: UNDO_LABEL, run: () => void undo(field, inverse) } }),
      });
      tellDone(field, operation, answer);
      return true;
    },
  };
}
