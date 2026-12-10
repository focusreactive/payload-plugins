import type { FieldTranslationResult } from "../../../../types/wire/field-translation.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import type { LocaleChoice } from "../../../entities/translation/index.js";
import { ApiRequestError } from "../../../shared/api/errors/ApiRequestError.js";
import type { ControlOutcome, FieldControlView, LocalePair } from "./FieldControl.types.js";

type ViewInput = {
  allowed: boolean;
  saved: boolean;
  pair: LocalePair | null;
  outcome: ControlOutcome;
};

type PairInput = {
  locales: readonly LocaleChoice[];
  defaultLocale: LocaleCode | undefined;
  target: LocaleCode;
};

export function localePairOf({ locales, defaultLocale, target }: PairInput): LocalePair | null {
  if (target === defaultLocale) return null;
  const original = locales.find((locale) => locale.code === defaultLocale);
  if (!original) return null;
  return {
    original,
    target: locales.find((locale) => locale.code === target) ?? { code: target, label: target },
  };
}

const FIELD_REFUSED =
  "You may not translate this field: you lack the right to translate, or you may not change this document.";

function readable(error: Error): Error {
  return error instanceof ApiRequestError && error.status === 403
    ? new Error(FIELD_REFUSED)
    : error;
}

function madeElsewhere(outcome: ControlOutcome, target: LocaleCode): boolean {
  return "target" in outcome && outcome.target !== target;
}

export function fieldControlView({ allowed, saved, pair, outcome }: ViewInput): FieldControlView {
  if (!allowed || !saved || !pair) return { kind: "hidden" };
  if (madeElsewhere(outcome, pair.target.code)) return { kind: "ready", notice: null };
  switch (outcome.kind) {
    case "idle":
      return { kind: "ready", notice: null };
    case "translating":
      return { kind: "translating" };
    case "translated":
      return { kind: "translated" };
    case "failed":
      return { kind: "failed", error: readable(outcome.error) };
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
  request: { previous: unknown; target: LocaleCode }
): ControlOutcome {
  if (answer.status === "translated") return { kind: "translated", ...request };
  return { kind: "noted", notice: answer.notice, target: request.target };
}
