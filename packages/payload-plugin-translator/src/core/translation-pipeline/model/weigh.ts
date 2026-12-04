import type { TranslatableValue } from "../../domain/translation-providers/index.js";

export type Weight = {
  readonly characters: number;
  readonly entries: number;
};

/**
 * A segments value is charged one entry per segment: core cannot see how a provider encodes them,
 * so it charges the worst case, where each segment takes its own reply property.
 */
export function weigh(value: TranslatableValue): Weight {
  if (value.kind === "text") return { characters: value.text.length, entries: 1 };

  let characters = 0;
  for (const segment of value.segments) characters += segment.text?.length ?? 0;
  return { characters, entries: value.segments.length };
}
