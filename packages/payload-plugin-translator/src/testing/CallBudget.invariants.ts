import { describe, expect, it } from "vitest";

import type {
  CallBudget,
  TranslatableValue,
  TranslationInput,
  TranslationOutput,
  TranslationProvider,
} from "../core/domain/translation-providers/index.js";
import type { BudgetProbe } from "./CallBudget.types.js";
import { manyValues, oneParagraphOf, requestOf, spread, textOf } from "./CallBudget.probes.js";

const answeredSomething = (output: TranslationOutput): boolean => {
  return Object.values(output).some((value) => value.kind !== "failed");
};

const everyKeyWasSent = (output: TranslationOutput, input: TranslationInput): boolean => {
  return Object.keys(output).every((key) => Object.hasOwn(input, key));
};

const everyKeyCameBack = (output: TranslationOutput, input: TranslationInput): boolean => {
  return Object.keys(input).every((key) => Object.hasOwn(output, key));
};

/**
 * Asserts that a provider survives calls packed to the budget it declares.
 *
 * Makes real provider calls and costs what they cost: run it against the provider a host ships,
 * never a stub. A provider declaring no budget has nothing to prove and one check says so.
 * It does not prove that a *segments* value holding `maxCharacters` survives.
 * Importing this module loads `vitest`, so it belongs in a test file.
 *
 * @since 1.0.0
 */
export function assertCallBudgetIsHonest(
  name: string,
  provider: TranslationProvider,
  probe: BudgetProbe
): void {
  const budget: CallBudget | undefined = provider.capabilities?.callBudget;

  describe(name, () => {
    if (!budget) {
      it("declares no call budget, so every call is unlimited and nothing is packed to a ceiling", () => {
        expect(provider.capabilities?.callBudget).toBeUndefined();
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
