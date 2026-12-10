import { type MessageKey, type Translate, translateEnglish } from "../../translations/translate.js";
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

import {
  inverseOf,
  NO_INVERSE,
  NO_ROW_ANSWER,
  rowAddressOf,
  ROWS_CHANGED,
} from "../../shared/rowOperation.js";
import { pathOf } from "../../shared/fieldKey.js";
import { documentAddressOf } from "../../shared/veDocument.js";
import { NOTICE_SHOWN_MS } from "../inlineEditing/saveStatus.js";

export type RowsDone = { field: VeRowsField; rowId: string | null; isNew: boolean };

export type RowInTheAdmin = { path: string; key: string };

export type RowOperationsDeps = {
  executorOf(document: VeDocument): RowExecutor | null;
  getLocale(): string | undefined;
  t?: Translate;
  notify(notice: StatusNotice): void;
  savedDocumentOf?(document: VeDocument): SavedDocument | null;
  withdraw?(id: string): void;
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

const DONE_LABELS: Record<Exclude<OperationType, "setVisibility">, MessageKey> = {
  add: "rows.added",
  duplicate: "rows.duplicated",
  move: "rows.moved",
  remove: "rows.removed",
  restore: "rows.restored",
};

const PENDING_LABELS: Record<Exclude<OperationType, "setVisibility">, MessageKey> = {
  add: "rows.adding",
  duplicate: "rows.duplicating",
  move: "rows.moving",
  remove: "rows.removing",
  restore: "rows.restoring",
};

const ADDS_A_ROW: ReadonlySet<string> = new Set(["add", "duplicate"]);

const doneLabelOf = (operation: VeRowOperation, isOfAHiddenRow: boolean): MessageKey => {
  if (operation.type === "duplicate" && isOfAHiddenRow) return "rows.duplicatedHidden";
  if (operation.type !== "setVisibility") return DONE_LABELS[operation.type];
  return operation.hidden ? "rows.hidden" : "rows.shown";
};

const pendingLabelOf = (operation: VeRowOperation): MessageKey => {
  if (operation.type !== "setVisibility") return PENDING_LABELS[operation.type];
  return operation.hidden ? "rows.hiding" : "rows.showing";
};

export const PENDING_TOLD_AFTER_MS = 300;

const ROW_REFUSAL_LABELS: Record<VeRowRefusal, MessageKey> = {
  busy: "rows.busy",
  changed: "save.changed",
  edge: "rows.edge",
  failed: "rows.failed",
  limit: "rows.limit",
  "not-editable": "rows.notEditable",
};

export const MOVES_UNDONE_TOGETHER_MS = NOTICE_SHOWN_MS;

export const NEW_ROW_UNDO_KEPT_MS = 60_000;

type MovesOfOneRow = { address: string; inverses: readonly VeRowOperation[]; until: number };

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

export function createRowOperations({
  executorOf,
  getLocale,
  t = translateEnglish,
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
      () => notify({ isPending: true, label: t(pendingLabelOf(operation)) }),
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
      id: ROW_REFUSAL_LABELS[refusal],
      label: t(ROW_REFUSAL_LABELS[refusal]),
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
    notify({ label: t(isRestoredInOneLocaleOnly ? "rows.partiallyRestored" : "rows.undone") });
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
      notify({ hasFailed: true, label: t("save.failed") });
      for (const listener of notSavedListeners) listener(document);
    },
    takeBack: (refusal) => withdraw(ROW_REFUSAL_LABELS[refusal]),
    showAgain(rows) {
      const field = fieldInTheLocaleOfThePage(rows);
      executorOf(field)?.showAgain?.(field);
    },
    tellNotShown(field, row) {
      notify({
        label: t("rows.notShown"),
        opens: rowInTheAdminOf(field, row),
        staysUntilDismissed: true,
        ...undoOfTheNewRow(field, row),
      });
    },
    openInTheAdmin(field, row) {
      const document = fieldInTheLocaleOfThePage(field);
      if (openRow(document, row)) return;
      notify({
        label: t("rows.fillIn"),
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
        label: t("rows.undo"),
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
          ? t("rows.removedForGood")
          : t(doneLabelOf(operation, isOfAHiddenRow)),
        ...(action && { action }),
      });
      tellDone(field, operation, answer);
      return answer;
    },
  };
}
