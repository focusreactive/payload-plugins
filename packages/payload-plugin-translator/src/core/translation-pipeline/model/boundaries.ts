import type { TranslatableValue } from "../../domain/translation-providers/index.js";

/**
 * A host names its locales freely — Payload accepts `en_US`, which `Intl` rejects — so a tag that
 * is not canonical falls back to the runtime default rather than throwing on the cut path.
 */
const asBcp47 = (locale: string): string | undefined => {
  try {
    return Intl.getCanonicalLocales(locale)[0];
  } catch {
    return undefined;
  }
};

const partsBy = (
  granularity: "sentence" | "word",
  text: string,
  locale: string
): readonly string[] => {
  const segmenter = new Intl.Segmenter(asBcp47(locale), { granularity });
  const parts = [...segmenter.segment(text)].map((piece) => piece.segment);
  return parts.length > 0 ? parts : [text];
};

export const sentenceParts = (text: string, locale: string): readonly string[] =>
  partsBy("sentence", text, locale);

export const wordParts = (text: string, locale: string): readonly string[] =>
  partsBy("word", text, locale);

/** Greedy fill, in source order. Undefined when one part alone is already over the ceiling. */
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
 * The string a value carries, when the whole value is that one string. A paragraph of several runs
 * needs a run boundary, a rung this ladder does not have; one that also carries a placeholder — a
 * line break, an inline block — cannot be rebuilt from text alone without losing the placeholder,
 * and `checkSegments` would then refuse the rejoined answer for a segment it never got back.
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
 * Cuts a value into parts that each fit `maxCharacters`, or answers `undefined` when no boundary
 * this ladder knows can divide it. Sentences first, then words: a seam between sentences costs the
 * model less context than a seam between words.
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
