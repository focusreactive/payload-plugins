import type {
  VeBlockTemplateOption,
  VeDocument,
  VeNewRow,
  VeRowOperation,
  VeRowOperationAnswer,
  VeRowOptions,
  VeRowRefusal,
  VeRowsField,
} from "../../shared/protocol.js";
import type { SavedDocument, StatusNotice } from "../inlineEditing/saveStatus.js";
import type { Foresight } from "./foreseenRows.js";
import type { RowExecutor } from "./rowExecutor.js";

import { NO_ROW_ANSWER, rowAddressOf, ROWS_CHANGED } from "../../shared/rowOperation.js";
import { pathOf } from "../../shared/fieldKey.js";
import { documentAddressOf } from "../../shared/veDocument.js";
import { NOTICE_SHOWN_MS } from "../inlineEditing/saveStatus.js";

export type RowsDone = { field: VeRowsField; rowId: string | null; isNew: boolean };

export type RowInTheAdmin = { path: string; key: string };

export type RowOperationsDeps = {
  executorOf(document: VeDocument): RowExecutor | null;
  getLocale(): string | undefined;
  notify(notice: StatusNotice): void;
  savedDocumentOf?(document: VeDocument): SavedDocument | null;
  withdraw?(label: string): void;
  rowInTheAdminOf?(document: VeDocument, row: RowInTheAdmin): SavedDocument | null;
  openRow?(document: VeDocument, row: RowInTheAdmin): boolean;
};

export type FieldOfRows = VeDocument & { path: string; key?: string };

export type Foresee = (field: VeRowsField, operation: VeRowOperation) => Foresight;

export interface RowOperations {
  isOfferedFor(document: VeDocument): boolean;
  optionsOf(field: FieldOfRows, rowId?: string): Promise<VeRowOptions | null>;
  templatesOf(field: FieldOfRows): Promise<VeBlockTemplateOption[] | null>;
  prepare(field: FieldOfRows, row: VeNewRow): void;
  run(
    field: FieldOfRows,
    operation: VeRowOperation,
    canBeUndone?: boolean,
    isOfAHiddenRow?: boolean
  ): Promise<VeRowOperationAnswer>;
  foreseeWith(foresee: Foresee): () => void;
  refuse(refusal: VeRowRefusal): void;
  takeBack(refusal: VeRowRefusal): void;
  showAgain(field: FieldOfRows): void;
  tellNotShown(field: FieldOfRows, row: RowInTheAdmin): void;
  openInTheAdmin(field: FieldOfRows, row: RowInTheAdmin): void;
  onDone(listener: (done: RowsDone) => void): () => void;
  tellNotSaved(document: VeDocument): void;
  onNotSaved(listener: (document: VeDocument) => void): () => void;
}

type OperationType = VeRowOperation["type"];

export const UNDO_LABEL = "Undo";

export const UNDONE_LABEL = "Undone";

export const RESTORED_IN_ONE_LOCALE_LABEL = "Restored in this language only, check the others";

export const DONE_LABELS: Record<Exclude<OperationType, "setVisibility">, string> = {
  add: "Added",
  duplicate: "Duplicated",
  move: "Moved",
  remove: "Removed",
  restore: "Restored",
};

export const HIDDEN_LABEL = "Hidden";

export const SHOWN_LABEL = "Shown";

export const PENDING_LABELS: Record<Exclude<OperationType, "setVisibility">, string> = {
  add: "Adding…",
  duplicate: "Duplicating…",
  move: "Moving…",
  remove: "Removing…",
  restore: "Restoring…",
};

export const HIDING_LABEL = "Hiding…";

export const SHOWING_LABEL = "Showing…";

export const DUPLICATED_HIDDEN_LABEL = "Duplicated, hidden";

export const REMOVED_FOR_GOOD_LABEL = "Removed, too large to undo";

export const NOT_SHOWN_LABEL = "Added — not shown on this page";

export const FILL_IN_LABEL = "Added — fill it in";

export const NOT_SAVED_LABEL = "Not saved";

const ADDS_A_ROW: ReadonlySet<string> = new Set(["add", "duplicate"]);

const doneLabelOf = (operation: VeRowOperation, isOfAHiddenRow: boolean): string => {
  if (operation.type === "duplicate" && isOfAHiddenRow) return DUPLICATED_HIDDEN_LABEL;
  if (operation.type !== "setVisibility") return DONE_LABELS[operation.type];
  return operation.hidden ? HIDDEN_LABEL : SHOWN_LABEL;
};

const pendingLabelOf = (operation: VeRowOperation): string => {
  if (operation.type !== "setVisibility") return PENDING_LABELS[operation.type];
  return operation.hidden ? HIDING_LABEL : SHOWING_LABEL;
};

export const PENDING_TOLD_AFTER_MS = 300;

export const ROW_REFUSAL_LABELS: Record<VeRowRefusal, string> = {
  busy: "Still loading, try again",
  changed: "Changed elsewhere, reload the page",
  edge: "This row cannot move any further",
  failed: "Not done",
  limit: "The row limit of this field is reached",
  "not-editable": "These rows cannot be changed here",
};

export const MOVES_UNDONE_TOGETHER_MS = NOTICE_SHOWN_MS;

export const NEW_ROW_UNDO_KEPT_MS = 60_000;

type MovesOfOneRow = { address: string; inverses: readonly VeRowOperation[]; until: number };

const NO_INVERSE = null;

const UNFORESEEN: Foresight = { settle: () => undefined };

const once = (run: () => Promise<void>): (() => void) => {
  let hasRun = false;
  return () => {
    if (hasRun) return;
    hasRun = true;
    void run();
  };
};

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
  savedDocumentOf = () => null,
  withdraw = () => undefined,
  rowInTheAdminOf = () => null,
  openRow = () => false,
}: RowOperationsDeps): RowOperations {
  const doneListeners = new Set<(done: RowsDone) => void>();
  const notSavedListeners = new Set<(document: VeDocument) => void>();
  const documentsChangedInTheForm = new Set<string>();
  let foresee: Foresee = () => UNFORESEEN;

  const tellDone = (
    field: VeRowsField,
    operation: VeRowOperation,
    answer: VeRowOperationAnswer
  ) => {
    const done = {
      field,
      isNew: ADDS_A_ROW.has(operation.type) && answer.newRowId !== undefined,
      rowId: affectedRowOf(operation, answer),
    };
    for (const listener of doneListeners) listener(done);
  };

  const fieldInTheLocaleOfThePage = ({
    collectionSlug,
    docId,
    key,
    kind,
    path,
  }: FieldOfRows): VeRowsField => {
    const locale = getLocale();
    return {
      collectionSlug,
      kind,
      path,
      ...(docId !== undefined && { docId }),
      ...(key !== undefined && { key }),
      ...(locale !== undefined && { locale }),
    };
  };

  const earlierAnswers = new Map<string, Promise<unknown>>();

  const operateAfter = async (
    earlier: Promise<unknown>,
    field: VeRowsField,
    operation: VeRowOperation
  ): Promise<VeRowOperationAnswer> => {
    const tellItIsPending = setTimeout(
      () => notify({ isPending: true, label: pendingLabelOf(operation) }),
      PENDING_TOLD_AFTER_MS
    );
    await earlier;
    try {
      return (await executorOf(field)?.operate(field, operation)) ?? NO_ROW_ANSWER;
    } catch {
      return NO_ROW_ANSWER;
    } finally {
      clearTimeout(tellItIsPending);
    }
  };

  const operate = (
    field: VeRowsField,
    operation: VeRowOperation
  ): Promise<VeRowOperationAnswer> => {
    const address = documentAddressOf(field);
    const answer = operateAfter(earlierAnswers.get(address) ?? Promise.resolve(), field, operation);
    earlierAnswers.set(address, answer);
    return answer;
  };

  const tellRefusal = (refusal: VeRowRefusal = "failed") => {
    notify({
      asksToReload: refusal === ROWS_CHANGED,
      hasFailed: true,
      label: ROW_REFUSAL_LABELS[refusal],
    });
  };

  let movesOfOneRow: MovesOfOneRow | null = null;
  const undoOfNewRows = new Map<
    string,
    { action: NonNullable<StatusNotice["action"]>; until: number }
  >();

  const newRowAddressOf = (field: VeRowsField, key: string): string =>
    `${documentAddressOf(field)}|${key}`;

  const undoOfTheNewRow = (field: VeRowsField, row: RowInTheAdmin) => {
    const address = newRowAddressOf(fieldInTheLocaleOfThePage(field), row.key);
    const kept = undoOfNewRows.get(address);
    if (!kept || Date.now() >= kept.until) return {};
    return { action: { ...kept.action, until: Date.now() + NOTICE_SHOWN_MS } };
  };

  const inversesOf = (
    field: VeRowsField,
    operation: VeRowOperation,
    inverse: VeRowOperation
  ): VeRowOperation[] => {
    const earlier = movesOfOneRow;
    movesOfOneRow = null;
    if (operation.type !== "move") return [inverse];
    const address = rowAddressOf(field, operation.rowId);
    const continuesTheMoves = earlier?.address === address && Date.now() <= earlier.until;
    const inverses = continuesTheMoves ? [inverse, ...earlier.inverses] : [inverse];
    movesOfOneRow = { address, inverses, until: Date.now() + MOVES_UNDONE_TOGETHER_MS };
    return inverses;
  };

  const undo = async (field: VeRowsField, inverses: readonly VeRowOperation[]) => {
    movesOfOneRow = null;
    let isRestoredInOneLocaleOnly = false;
    const foresights = inverses.map((inverse) => foresee(field, inverse));
    for (const [position, inverse] of inverses.entries()) {
      const answer = await operate(field, inverse);
      if (!answer.ok) {
        for (const foresight of foresights.slice(position)) foresight.settle(answer);
        tellRefusal(answer.refusal);
        return;
      }
      foresights[position]?.settle(answer);
      isRestoredInOneLocaleOnly ||= answer.inOneLocaleOnly === true;
      tellDone(field, inverse, answer);
    }
    notify({ label: isRestoredInOneLocaleOnly ? RESTORED_IN_ONE_LOCALE_LABEL : UNDONE_LABEL });
  };

  return {
    foreseeWith(foreseeing) {
      foresee = foreseeing;
      return () => {
        if (foresee === foreseeing) foresee = () => UNFORESEEN;
      };
    },
    isOfferedFor: (document) => executorOf(document) !== null,
    onNotSaved(listener) {
      notSavedListeners.add(listener);
      return () => {
        notSavedListeners.delete(listener);
      };
    },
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
    prepare(rows, row) {
      const field = fieldInTheLocaleOfThePage(rows);
      executorOf(field)?.prepare?.(field, row);
    },
    async templatesOf(row) {
      const field = fieldInTheLocaleOfThePage(row);
      try {
        return (await executorOf(field)?.templatesOf(field)) ?? null;
      } catch {
        return null;
      }
    },
    refuse: (refusal) => tellRefusal(refusal),
    tellNotSaved(document) {
      if (!documentsChangedInTheForm.has(documentAddressOf(document))) return;
      movesOfOneRow = null;
      notify({ hasFailed: true, label: NOT_SAVED_LABEL });
      for (const listener of notSavedListeners) listener(document);
    },
    takeBack: (refusal) => withdraw(ROW_REFUSAL_LABELS[refusal]),
    showAgain(rows) {
      const field = fieldInTheLocaleOfThePage(rows);
      executorOf(field)?.showAgain?.(field);
    },
    tellNotShown(field, row) {
      notify({
        label: NOT_SHOWN_LABEL,
        opens: rowInTheAdminOf(field, row),
        staysUntilDismissed: true,
        ...undoOfTheNewRow(field, row),
      });
    },
    openInTheAdmin(field, row) {
      const document = fieldInTheLocaleOfThePage(field);
      if (openRow(document, row)) return;
      notify({
        label: FILL_IN_LABEL,
        opens: rowInTheAdminOf(document, row),
        staysUntilDismissed: true,
        ...undoOfTheNewRow(field, row),
      });
    },
    async run(row, operation, canBeUndone = true, isOfAHiddenRow = false) {
      const field = fieldInTheLocaleOfThePage(row);
      const answer = await operate(field, operation);
      if (!answer.ok) {
        movesOfOneRow = null;
        tellRefusal(answer.refusal);
        return answer;
      }
      if (operation.type !== "move") movesOfOneRow = null;
      const inverse = canBeUndone ? inverseOf(operation, answer) : NO_INVERSE;
      const inverses = inverse ? inversesOf(field, operation, inverse) : null;
      const savesADraft = executorOf(field)?.savesADraft === true;
      const savedAsADraftOf = savesADraft ? savedDocumentOf(field) : null;
      if (!savesADraft) documentsChangedInTheForm.add(documentAddressOf(field));
      const isOfANewRow = answer.newRowId !== undefined;
      const action = inverses && {
        isOfANewRow,
        label: UNDO_LABEL,
        run: once(() => undo(field, inverses)),
        until: Date.now() + NOTICE_SHOWN_MS,
      };
      for (const [address, kept] of undoOfNewRows) {
        if (Date.now() >= kept.until) undoOfNewRows.delete(address);
      }
      if (action && answer.newRowId !== undefined) {
        const key = pathOf([field.key ?? field.path, answer.newRowId]);
        undoOfNewRows.set(newRowAddressOf(field, key), {
          action,
          until: Date.now() + NEW_ROW_UNDO_KEPT_MS,
        });
      }
      notify({
        ...(savedAsADraftOf && !answer.cannotBeUndone && { document: savedAsADraftOf }),
        label: answer.cannotBeUndone
          ? REMOVED_FOR_GOOD_LABEL
          : doneLabelOf(operation, isOfAHiddenRow),
        ...(action && { action }),
      });
      tellDone(field, operation, answer);
      return answer;
    },
  };
}
