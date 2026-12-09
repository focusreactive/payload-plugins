import type { FieldLike } from "../../../core/kernel/field-traversal/index.js";
import { DataReconciler } from "../../../core/translation-pipeline/stages/data-reconciler/index.js";
import type { LocaleRows } from "../../../types/wire/DocumentTranslationState.js";

export function localeRowsOf(question: {
  schema: FieldLike[];
  source: Record<string, unknown>;
  target: Record<string, unknown>;
}): LocaleRows {
  const { schema, source, target } = question;
  const answer = new DataReconciler(schema).reconcileRun(source, target, {
    selection: "all",
    mode: "update",
    unlinkedLists: "skip",
    answers: {},
  });
  return { unlinkedLists: answer.unlinkedLists, missingRows: answer.insertedRows };
}
