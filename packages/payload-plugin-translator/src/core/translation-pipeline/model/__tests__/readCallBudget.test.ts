import { describe, expect, it } from "vitest";

import { TranslatorConfigError } from "../../../errors/TranslatorConfigError.js";
import { readCallBudget } from "../readCallBudget.js";

describe("readCallBudget", () => {
  it("reads a provider that declares nothing as unlimited", () => {
    expect(readCallBudget(undefined)).toEqual({
      maxCharacters: Number.POSITIVE_INFINITY,
      maxEntries: Number.POSITIVE_INFINITY,
    });
  });

  it("reads a declared budget as declared", () => {
    expect(readCallBudget({ maxCharacters: 100, maxEntries: 10 })).toEqual({
      maxCharacters: 100,
      maxEntries: 10,
    });
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    "refuses maxCharacters %s at parse time",
    (bad) => {
      expect(() => readCallBudget({ maxCharacters: bad, maxEntries: 10 })).toThrow(
        TranslatorConfigError
      );
      expect(() => readCallBudget({ maxCharacters: bad, maxEntries: 10 })).toThrow(
        /maxCharacters/u
      );
    }
  );

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    "refuses maxEntries %s at parse time",
    (bad) => {
      expect(() => readCallBudget({ maxCharacters: 100, maxEntries: bad })).toThrow(
        TranslatorConfigError
      );
      expect(() => readCallBudget({ maxCharacters: 100, maxEntries: bad })).toThrow(/maxEntries/u);
    }
  );
});
