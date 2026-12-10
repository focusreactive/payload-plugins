import type {
  TranslatableValue,
  TranslationInput,
  TranslationRequest,
} from "../core/domain/translation-providers/index.js";
import type { BudgetProbe } from "./CallBudget.types.js";

const DOCUMENT = { kind: "collection", collection: "call-budget-probe", id: "worst-case" } as const;
const WORD = "lantern";

export const requestOf = (probe: BudgetProbe): TranslationRequest => {
  return {
    sourceLng: probe.sourceLng,
    targetLng: probe.targetLng,
    document: DOCUMENT,
  };
};

/**
 * Real words rather than one repeated letter: a model asked to translate noise may answer noise.
 * The text never ends in a space, which a client may trim, sending less than the budget claimed.
 */
export const textOf = (characters: number): string => {
  const filler = `${WORD} `.repeat(Math.ceil(characters / (WORD.length + 1)));
  const cut = filler.slice(0, characters);
  return cut.endsWith(" ") ? `${cut.slice(0, -1)}s` : cut;
};

/**
 * No value is left empty and nothing is lost to rounding: an empty value is not a worst case, and
 * a provider may answer it with nothing for reasons that have no bearing on the budget.
 */
export const spread = (characters: number, count: number): number[] => {
  const values = Math.min(count, characters);
  const each = Math.floor(characters / values);
  const remainder = characters % values;
  return Array.from({ length: values }, (_, index) => each + (index < remainder ? 1 : 0));
};

export const manyValues = (count: number, characters: number): TranslationInput => {
  const input: Record<number, TranslatableValue> = {};
  for (let index = 0; index < count; index += 1) {
    input[index] = { kind: "text", text: textOf(characters) };
  }
  return input;
};

export const oneParagraphOf = (segments: number, characters: number): TranslationInput => {
  return {
    0: {
      kind: "segments",
      segments: Array.from({ length: segments }, (_, id) => ({ id, text: textOf(characters) })),
    },
  };
};
