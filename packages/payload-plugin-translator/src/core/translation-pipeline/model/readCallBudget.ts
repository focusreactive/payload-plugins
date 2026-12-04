import { TranslatorConfigError } from "../../errors/TranslatorConfigError.js";
import type { CallBudget } from "../../domain/translation-providers/index.js";
import type { ParsedCallBudget } from "./CallPlan.types.js";

export const UNLIMITED_CALL_BUDGET: ParsedCallBudget = {
  maxCharacters: Number.POSITIVE_INFINITY,
  maxEntries: Number.POSITIVE_INFINITY,
};

const ceilingOf = (name: string, declared: number): number => {
  if (!Number.isFinite(declared) || declared <= 0) {
    throw new TranslatorConfigError(
      `[payload-plugin-translator] callBudget.${name} must be a positive finite number (got ${declared}); omit callBudget entirely for no limit`
    );
  }
  return declared;
};

export function readCallBudget(budget: CallBudget | undefined): ParsedCallBudget {
  if (!budget) return UNLIMITED_CALL_BUDGET;
  return {
    maxCharacters: ceilingOf("maxCharacters", budget.maxCharacters),
    maxEntries: ceilingOf("maxEntries", budget.maxEntries),
  };
}
