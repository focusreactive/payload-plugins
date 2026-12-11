import { andList } from "../../../shared/lib/text/andList.js";
import type { FailedBarState, LabelOf } from "./BarText.types.js";

export function failedLine({ failedLocale }: FailedBarState, labelOf: LabelOf): string {
  return `${labelOf(failedLocale)} failed`;
}

export function retryText(count: number): string {
  return count > 1 ? `Retry all ${count}` : "Retry";
}

export function retryNote(labels: readonly string[]): string {
  return `Repeats the translation of ${andList(labels)}.`;
}

export function replacesFailedRun(labels: readonly string[]): string {
  const verb = labels.length === 1 ? "stays" : "stay";
  return `Starting a new run replaces the failed one — ${andList(labels)} ${verb} untranslated.`;
}
