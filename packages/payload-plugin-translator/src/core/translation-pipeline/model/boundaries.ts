import { asBcp47 } from "../../kernel/utils/asBcp47.js";
import type { TranslatableValue } from "../../domain/translation-providers/index.js";

const partsBy = (
  granularity: "sentence" | "word",
  text: string,
  locale: string
): readonly string[] => {
  const segmenter = new Intl.Segmenter(asBcp47(locale), { granularity });
  const parts = [...segmenter.segment(text)].map((piece) => piece.segment);
  return parts.length > 0 ? parts : [text];
};

export const sentenceParts = (text: string, locale: string): readonly string[] => {
  return partsBy("sentence", text, locale);
};

export const wordParts = (text: string, locale: string): readonly string[] => {
  return partsBy("word", text, locale);
};

function packed(parts: readonly string[], maxCharacters: number): string[] | undefined {
  const packs: string[] = [];
  let open = "";
  for (const part of parts) {
    if (part.length > maxCharacters) return undefined;
    if (open.length + part.length <= maxCharacters) {
      open += part;
      continue;
    }
    if (open !== "") packs.push(open);
    open = part;
  }
  if (open !== "") packs.push(open);
  return packs;
}

/**
 * Only a single-segment value: text joined from several runs cannot be rebuilt with its segment
 * ids and placeholders, and `checkSegments` would refuse the rejoined answer.
 */
function soleText(value: TranslatableValue): string | undefined {
  if (value.kind === "text") return value.text;
  if (value.segments.length !== 1) return undefined;
  return value.segments[0]?.text ?? undefined;
}

const rebuild = (value: TranslatableValue, text: string): TranslatableValue => {
  if (value.kind === "text") return { kind: "text", text };
  const id = value.segments[0]?.id ?? 0;
  return { kind: "segments", segments: [{ id, text }] };
};

/**
 * Sentences before words: a seam between sentences costs the model less context.
 */
export function cutValue(
  value: TranslatableValue,
  locale: string,
  maxCharacters: number
): readonly TranslatableValue[] | undefined {
  const text = soleText(value);
  if (text === undefined) return undefined;
  if (text.length <= maxCharacters) return [value];

  const packs =
    packed(sentenceParts(text, locale), maxCharacters) ??
    packed(wordParts(text, locale), maxCharacters);

  return packs?.map((part) => rebuild(value, part));
}
