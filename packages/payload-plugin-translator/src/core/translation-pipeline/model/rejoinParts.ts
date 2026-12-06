import { restoreEdgeWhitespace } from "../../kernel/lexical/checkSegments.js";
import type {
  TranslatableValue,
  TranslatedValue,
} from "../../domain/translation-providers/index.js";
import type { AnsweredPart } from "./CallPlan.types.js";
const sourceTextOf = (value: TranslatableValue): string => {
  return value.kind === "text" ? value.text : (value.segments[0]?.text ?? "");
};

function answeredTextOf(part: AnsweredPart): string | undefined {
  const { piece, answer } = part;
  if (answer === undefined || answer.kind !== piece.value.kind) return undefined;
  const text = answer.kind === "text" ? answer.text : answer.segments[0]?.text;
  return text === undefined ? undefined : restoreEdgeWhitespace(text, sourceTextOf(piece.value));
}

const firstFailed = (ordered: readonly AnsweredPart[]): TranslatedValue | undefined => {
  return ordered.find((part) => part.answer?.kind === "failed")?.answer;
};

const wrongKind = (): TranslatedValue => {
  return { kind: "failed", code: "wrong-kind" };
};

const asValue = (shape: TranslatableValue, text: string): TranslatedValue | undefined => {
  if (shape.kind === "text") return { kind: "text", text };
  const id = shape.segments[0]?.id;
  return id === undefined ? undefined : { kind: "segments", segments: [{ id, text }] };
};

/**
 * Nothing rather than a partial value: half translated would come back in two languages.
 *
 * Edges are restored per part because a model trims the whitespace a cut left at a seam.
 */
export function rejoinParts(parts: readonly AnsweredPart[]): TranslatedValue | undefined {
  const expected = parts[0]?.piece.partCount;
  if (expected === undefined || parts.length !== expected) return undefined;

  const ordered = [...parts].sort((left, right) => left.piece.partIndex - right.piece.partIndex);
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
