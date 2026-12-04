import type {
  TranslatedValue,
  TranslationOutput,
} from "../../domain/translation-providers/index.js";
import type { CallPlan } from "./CallPlan.js";
import { type AnsweredPart, rejoinParts } from "./rejoinParts.js";

/**
 * The per-call answers as one answer keyed by the original index.
 *
 * Only the positions a call was actually sent are read, so a key the provider invented reaches
 * nothing. A call that answered nothing contributes nothing, which is not the same as a failure.
 */
export function mergeAnswers(
  plan: CallPlan,
  outputs: readonly (TranslationOutput | undefined)[]
): TranslationOutput {
  const byIndex = new Map<number, AnsweredPart[]>();

  for (const [position, call] of plan.calls.entries()) {
    const output = outputs[position];
    for (const [slot, piece] of call.values.entries()) {
      const parts = byIndex.get(piece.index) ?? [];
      parts.push({ piece, answer: output?.[slot] });
      byIndex.set(piece.index, parts);
    }
  }

  const merged: Record<number, TranslatedValue> = {};
  for (const [index, parts] of byIndex) {
    const value = rejoinParts(parts);
    if (value !== undefined) merged[index] = value;
  }
  return merged;
}
