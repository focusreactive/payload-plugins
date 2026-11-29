import type {
  FieldTranslationNotice,
  FieldTranslationResult,
} from "../../../../types/wire/field-translation.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import type { LocaleChoice } from "../../../entities/translation/index.js";

/** What the last press led to. `previous` is the value from before the first translation of a series. */
export type ControlOutcome =
  | { kind: "idle" }
  | { kind: "translating"; previous: unknown }
  | { kind: "translated"; previous: unknown }
  | { kind: "failed"; previous: unknown; error: Error }
  | { kind: "noted"; notice: FieldTranslationNotice };

export type FieldControlView =
  | { kind: "hidden" }
  | { kind: "unsaved" }
  | { kind: "localized-list" }
  | { kind: "ready"; notice: FieldTranslationNotice | null }
  | { kind: "translating" }
  | { kind: "translated" }
  | { kind: "failed"; error: Error };

type ViewInput = {
  allowed: boolean;
  saved: boolean;
  original: LocaleChoice | null;
  outcome: ControlOutcome;
};

type OriginalInput = {
  locales: readonly LocaleChoice[];
  defaultLocale: LocaleCode | undefined;
  target: LocaleCode;
};

export function originalFor({
  locales,
  defaultLocale,
  target,
}: OriginalInput): LocaleChoice | null {
  if (target === defaultLocale) return null;
  return locales.find((locale) => locale.code === defaultLocale) ?? null;
}

export function fieldControlView({
  allowed,
  saved,
  original,
  outcome,
}: ViewInput): FieldControlView {
  if (!allowed || !original) return { kind: "hidden" };
  if (!saved) return { kind: "unsaved" };
  switch (outcome.kind) {
    case "idle":
      return { kind: "ready", notice: null };
    case "translating":
      return { kind: "translating" };
    case "translated":
      return { kind: "translated" };
    case "failed":
      return { kind: "failed", error: outcome.error };
    case "noted":
      return outcome.notice.reason === "localized-list"
        ? { kind: "localized-list" }
        : { kind: "ready", notice: outcome.notice };
    default: {
      const exhaustive: never = outcome;
      return exhaustive;
    }
  }
}

export function outcomeOf(
  answer: FieldTranslationResult,
  request: { previous: unknown }
): ControlOutcome {
  if (answer.status === "translated") return { kind: "translated", ...request };
  return { kind: "noted", notice: answer.notice };
}
