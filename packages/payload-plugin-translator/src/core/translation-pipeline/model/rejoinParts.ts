import { restoreEdges } from "../../kernel/lexical/checkSegments.js";
import type {
  TranslatableValue,
  TranslatedValue,
} from "../../domain/translation-providers/index.js";
import type { PlannedValue } from "./CallPlan.js";

export type AnsweredPart = {
  readonly piece: PlannedValue;
  readonly answer: TranslatedValue | undefined;
};

const sourceTextOf = (value: TranslatableValue): string =>
  value.kind === "text" ? value.text : (value.segments[0]?.text ?? "");

/** The one string an answer carries, or nothing when the provider answered in another shape. */
function answeredTextOf(part: AnsweredPart): string | undefined {
  const { piece, answer } = part;
  if (answer === undefined || answer.kind !== piece.value.kind) return undefined;
  const text = answer.kind === "text" ? answer.text : answer.segments[0]?.text;
  return text === undefined ? undefined : restoreEdges(text, sourceTextOf(piece.value));
}

const firstFailed = (ordered: readonly AnsweredPart[]): TranslatedValue | undefined =>
  ordered.find((part) => part.answer?.kind === "failed")?.answer;

const wrongKind = (): TranslatedValue => ({ kind: "failed", code: "wrong-kind" });

const asValue = (shape: TranslatableValue, text: string): TranslatedValue | undefined => {
  if (shape.kind === "text") return { kind: "text", text };
  const id = shape.segments[0]?.id;
  return id === undefined ? undefined : { kind: "segments", segments: [{ id, text }] };
};

/**
 * One value out of the parts it was cut into — or nothing, which leaves the whole value in its
 * source language. A value half translated would come back in two languages at once.
 *
 * Each part's own edges are restored before the parts are concatenated, because a model routinely
 * trims the space a cut left at the end of one part or the start of the next. Restoring per part
 * keeps the separator the source actually had, newline or tab included, and cannot double it.
 */
export function rejoinParts(parts: readonly AnsweredPart[]): TranslatedValue | undefined {
  const expected = parts[0]?.piece.ofParts;
  if (expected === undefined || parts.length !== expected) return undefined;

  const ordered = [...parts].sort((left, right) => left.piece.part - right.piece.part);
  const whole = ordered[0];
  if (whole === undefined) return undefined;
  if (expected === 1) return whole.answer;

  const refused = firstFailed(ordered);
  if (refused) return refused;

  let joined = "";
  for (const part of ordered) {
    const text = answeredTextOf(part);
    if (text === undefined) return part.answer === undefined ? undefined : wrongKind();
    joined += text;
  }

  return asValue(whole.piece.value, joined);
}
