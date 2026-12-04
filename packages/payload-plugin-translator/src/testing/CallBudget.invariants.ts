import { describe, expect, it } from "vitest";

import type {
  CallBudget,
  TranslatableValue,
  TranslationInput,
  TranslationOutput,
  TranslationProvider,
  TranslationRequest,
} from "../core/domain/translation-providers/index.js";

/**
 * The locale pair a probe call is made in; a provider may only be honest for the pairs it serves.
 *
 * @since 1.0.0
 */
export type BudgetProbe = {
  readonly sourceLng: string;
  readonly targetLng: string;
};

const DOCUMENT = { collection: "call-budget-probe", id: "worst-case" };

const requestOf = (probe: BudgetProbe): TranslationRequest => ({
  sourceLng: probe.sourceLng,
  targetLng: probe.targetLng,
  document: DOCUMENT,
});

const WORD = "lantern";

/** Real words rather than one repeated letter: a model asked to translate noise may answer noise. */
const textOf = (characters: number): string => {
  const filler = `${WORD} `.repeat(Math.ceil(characters / (WORD.length + 1)));
  const cut = filler.slice(0, characters);
  // A text ending in a space is one a client may trim, sending less than the budget claimed.
  return cut.endsWith(" ") ? `${cut.slice(0, -1)}s` : cut;
};

/**
 * `characters` spread over at most `count` values, nothing lost to rounding and no value left
 * empty: an empty value is not a worst case, and a provider may answer it with nothing for reasons
 * that have no bearing on the budget.
 */
const spread = (characters: number, count: number): number[] => {
  const values = Math.min(count, characters);
  const each = Math.floor(characters / values);
  const remainder = characters % values;
  return Array.from({ length: values }, (_, index) => each + (index < remainder ? 1 : 0));
};

const manyValues = (count: number, characters: number): TranslationInput => {
  const input: Record<number, TranslatableValue> = {};
  for (let index = 0; index < count; index += 1) {
    input[index] = { kind: "text", text: textOf(characters) };
  }
  return input;
};

const oneParagraphOf = (segments: number, characters: number): TranslationInput => ({
  0: {
    kind: "segments",
    segments: Array.from({ length: segments }, (_, id) => ({ id, text: textOf(characters) })),
  },
});

const answeredSomething = (output: TranslationOutput): boolean =>
  Object.values(output).some((value) => value.kind !== "failed");

const everyKeyWasSent = (output: TranslationOutput, input: TranslationInput): boolean =>
  Object.keys(output).every((key) => Object.hasOwn(input, key));

/**
 * A key missing from the reply is the quiet way a budget turns out to be a lie: the call completed,
 * nothing threw, and the values past some count simply never came back.
 */
const everyKeyCameBack = (output: TranslationOutput, input: TranslationInput): boolean =>
  Object.keys(input).every((key) => Object.hasOwn(output, key));

/**
 * The obligations a declared {@link CallBudget} owes the plugin, asserted against one provider.
 *
 * The plugin packs calls right up to a declared budget and never checks whether the provider
 * survives one. These checks do: each drives a corner of the declared rectangle and asserts that
 * the call completed, answered only keys it was sent, and translated at least one of them. The last
 * of those catches the quiet failure, where a reply at the ceiling comes back empty rather than
 * throwing.
 *
 * **This makes real provider calls and costs what they cost.** Run it against the provider a host
 * actually ships, not against a stub — a stub that answers nothing fails these checks, correctly,
 * because it cannot show that a budget holds.
 *
 * A provider declaring no budget has nothing to prove: one check runs, passes, and says so.
 *
 * What it does not prove: that a *segments* value holding `maxCharacters` survives. The segments
 * check drives the entry ceiling, which is the corner the design names; a paragraph that is long
 * rather than many-runned is covered only through the text checks.
 *
 * Importing this module loads `vitest`, so it belongs in a test file.
 *
 * @param name - how the provider under test is reported
 * @param provider - the provider whose declaration is being tested
 * @param probe - the locale pair to translate between
 * @since 1.0.0
 */
export function assertCallBudgetIsHonest(
  name: string,
  provider: TranslationProvider,
  probe: BudgetProbe
): void {
  const budget: CallBudget | undefined = provider.callBudget;

  describe(name, () => {
    if (!budget) {
      it("declares no call budget, so every call is unlimited and nothing is packed to a ceiling", () => {
        expect(provider.callBudget).toBeUndefined();
      });
      return;
    }

    const survives = async (input: TranslationInput): Promise<void> => {
      const output = await provider.translate(input, requestOf(probe));

      expect(everyKeyWasSent(output, input), "answered a key it was never sent").toBe(true);
      expect(everyKeyCameBack(output, input), "the reply left out values it was sent").toBe(true);
      expect(answeredSomething(output), "the reply translated nothing it was sent").toBe(true);
    };

    it("declares a budget whose two ceilings can both be reached at once", () => {
      expect(
        budget.maxEntries,
        "more entries than characters: no call can hold that many values and still carry text"
      ).toBeLessThanOrEqual(budget.maxCharacters);
    });

    it("takes maxEntries values in one call", async () => {
      await survives(manyValues(budget.maxEntries, 1));
    });

    it("takes maxCharacters of text in one value", async () => {
      await survives(manyValues(1, budget.maxCharacters));
    });

    it("takes a paragraph of maxEntries segments", async () => {
      await survives(oneParagraphOf(budget.maxEntries, 1));
    });

    it("takes both ceilings at once", async () => {
      const input: Record<number, TranslatableValue> = {};
      for (const [index, size] of spread(budget.maxCharacters, budget.maxEntries).entries()) {
        input[index] = { kind: "text", text: textOf(size) };
      }
      await survives(input);
    });
  });
}
