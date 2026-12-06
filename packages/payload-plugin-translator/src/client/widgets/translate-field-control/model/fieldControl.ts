import type { FieldTranslationResult } from "../../../../types/wire/field-translation.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import type { LocaleChoice } from "../../../entities/translation/index.js";
import type { ControlOutcome, FieldControlView } from "./FieldControl.types.js";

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
      return outcome.notice.reason === "unpaired-row"
        ? { kind: "unpaired", hint: outcome.notice.message }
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
