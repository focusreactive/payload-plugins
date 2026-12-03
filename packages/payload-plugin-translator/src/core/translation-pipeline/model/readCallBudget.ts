import { TranslatorConfigError } from "../../errors/TranslatorConfigError.js";
import type { CallBudget } from "../../domain/translation-providers/index.js";

/** A budget after parsing: both ceilings always present, `Infinity` standing for "no limit". */
export type ParsedCallBudget = {
  readonly maxCharacters: number;
  readonly maxEntries: number;
};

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

/**
 * The one place a declared budget is read. Everything downstream compares against two numbers, so
 * "declared nothing" becomes infinity here rather than an absence every caller has to test for.
 */
export function readCallBudget(budget: CallBudget | undefined): ParsedCallBudget {
  if (!budget) return UNLIMITED_CALL_BUDGET;
  return {
    maxCharacters: ceilingOf("maxCharacters", budget.maxCharacters),
    maxEntries: ceilingOf("maxEntries", budget.maxEntries),
  };
}
