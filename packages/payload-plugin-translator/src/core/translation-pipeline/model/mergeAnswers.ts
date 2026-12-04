import type {
  TranslatedValue,
  TranslationOutput,
} from "../../domain/translation-providers/index.js";
import type { AnsweredPart, CallPlan } from "./CallPlan.types.js";
import { rejoinParts } from "./rejoinParts.js";

export function mergeAnswers(
  plan: CallPlan,
  outputPerCall: readonly (TranslationOutput | undefined)[]
): TranslationOutput {
  const byIndex = new Map<number, AnsweredPart[]>();

  for (const [position, call] of plan.calls.entries()) {
    const output = outputPerCall[position];
    for (const [slot, piece] of call.values.entries()) {
      const parts = byIndex.get(piece.textMapIndex) ?? [];
      parts.push({ piece, answer: output?.[slot] });
      byIndex.set(piece.textMapIndex, parts);
    }
  }

  const merged: Record<number, TranslatedValue> = {};
  for (const [index, parts] of byIndex) {
    const value = rejoinParts(parts);
    if (value !== undefined) merged[index] = value;
  }
  return merged;
}
