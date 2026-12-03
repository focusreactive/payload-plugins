import type { TranslatableValue } from "../../domain/translation-providers/index.js";

/** What one value costs against the two ceilings of a parsed call budget. */
export type Weight = {
  readonly characters: number;
  readonly entries: number;
};

/**
 * Counts the text that crosses, never the wire. A segment carrying no text still costs an entry:
 * it occupies a reply property wherever its siblings travel as pieces.
 */
export function weigh(value: TranslatableValue): Weight {
  if (value.kind === "text") return { characters: value.text.length, entries: 1 };

  let characters = 0;
  for (const segment of value.segments) characters += segment.text?.length ?? 0;
  return { characters, entries: value.segments.length };
}
