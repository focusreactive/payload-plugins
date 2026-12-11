import { andList } from "../../../shared/lib/text/andList.js";
import { plural } from "../../../shared/lib/text/plural.js";
import { clockTime } from "../../../shared/lib/time/clockTime.js";
import type {
  IdleWords,
  IdleWordsState,
  LabelOf,
  LiveBarState,
  RunControlNames,
} from "./BarText.types.js";
import { hasGoneQuiet } from "./goneQuiet.js";
import { unansweredReason } from "./unmatchedBlockWords.js";

export function liveLine(state: LiveBarState, labelOf: LabelOf, now: Date): string {
  if (hasGoneQuiet(state.queuedAt, now)) {
    return `No news since ${clockTime(state.queuedAt)}: ${state.locales.map(labelOf).join(", ")}`;
  }
  if (state.kind === "queued") return `Queued: ${state.locales.map(labelOf).join(", ")}`;
  return `Translating ${labelOf(state.current)} — ${state.position} of ${plural(state.locales.length, "locale", "locales")}`;
}

export function idleWords(state: IdleWordsState, labelOf: LabelOf): IdleWords {
  switch (state.kind) {
    case "up-to-date":
      return { line: "Every locale is up to date", button: "Up to date" };
    case "nothing-ticked":
      return { line: "Tick a locale to translate", button: "Tick a locale" };
    case "unanswered": {
      const locale = labelOf(state.locale);
      return { line: unansweredReason(locale), button: `Answer for ${locale}` };
    }
  }
}

export function translateText(labels: readonly string[]): string {
  const [only] = labels;
  if (labels.length === 0) return "Translate";
  if (labels.length === 1 && only !== undefined) return `Translate ${only}`;
  return `Translate ${plural(labels.length, "locale", "locales")}`;
}

export function planSummary(locales: number, fields: number): string {
  const counted = plural(locales, "locale", "locales");
  return fields === 0 ? counted : `${counted} · ${plural(fields, "field", "fields")}`;
}

export function runControlNames(labels: readonly string[]): RunControlNames {
  const named = andList(labels);
  return {
    translate: `Translate ${named}`,
    runNow: `Run ${named} now`,
    cancel: `Cancel the translation of ${named}`,
    retry: `Retry the translation of ${named}`,
  };
}
