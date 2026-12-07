import { plural } from "../../../shared/lib/text/plural.js";
import { clockTime } from "../../../shared/lib/time/clockTime.js";
import type {
  FailedBarState,
  IdleReasonState,
  LabelOf,
  LiveBarState,
  RunControlNames,
} from "./BarText.types.js";
import { hasGoneQuiet } from "./goneQuiet.js";

const AND = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

export function liveLine(state: LiveBarState, labelOf: LabelOf, now: Date): string {
  if (hasGoneQuiet(state.queuedAt, now)) {
    return `No news since ${clockTime(state.queuedAt)}: ${state.locales.map(labelOf).join(", ")}`;
  }
  if (state.kind === "queued") return `Queued: ${state.locales.map(labelOf).join(", ")}`;
  return `Translating ${labelOf(state.current)} — ${state.position} of ${plural(state.locales.length, "locale", "locales")}`;
}

export function failedLine({ failedLocale, message }: FailedBarState, labelOf: LabelOf): string {
  return `${labelOf(failedLocale)} failed — ${message}`;
}

export function idleReason(state: IdleReasonState, labelOf: LabelOf): string {
  switch (state.kind) {
    case "nothing-ticked":
      return "No locale is ticked.";
    case "unanswered":
      return `Choose what to do with the lists without links in ${labelOf(state.locale)}.`;
    case "empty-pick":
      return `No field of ${labelOf(state.locale)} is ticked.`;
  }
}

export function translateText(labels: readonly string[]): string {
  const [only] = labels;
  if (labels.length === 0) return "Translate";
  if (labels.length === 1 && only !== undefined) return `Translate ${only}`;
  return `Translate ${plural(labels.length, "locale", "locales")}`;
}

export function planSummary(locales: number, fields: number): string {
  return `${plural(locales, "locale", "locales")} · ${plural(fields, "field", "fields")}`;
}

export function runControlNames(labels: readonly string[]): RunControlNames {
  const named = AND.format(labels);
  return {
    translate: `Translate ${named}`,
    runNow: `Run ${named} now`,
    cancel: `Cancel the translation of ${named}`,
    retry: `Retry the translation of ${named}`,
  };
}
