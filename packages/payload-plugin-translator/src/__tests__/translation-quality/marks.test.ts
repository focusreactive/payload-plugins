import { describe, expect, it } from "vitest";
import { keepsMarkTokens, marksReordered } from "./marks.js";

const sections = (marked: Record<string, string>): string => {
  return JSON.stringify({ marked, plain: {} });
};

describe("a plain value keeps its mark-like text", () => {
  it.each([
    ["the same tokens, in the same order", "Write <1> then </1>.", "Écrivez <1> puis </1>.", true],
    ["as many tokens, in another order", "Write <1> then </1>.", "Écrivez </1> puis <1>.", false],
    ["as many tokens, written another way", "Pick <7> or <8>.", "Choisissez < 7 > ou <8>.", false],
    ["as many tokens, of another kind", "Pick <7> or <8>.", "Choisissez <7/> ou <8>.", false],
    ["one token fewer", "Pick <7> or <8>.", "Choisissez <7>.", false],
  ])("only when the answer has %s", (_, source, answer, kept) => {
    expect(keepsMarkTokens(source, answer)).toBe(kept);
  });
});

describe("a reply reorders the marks it was sent", () => {
  const sent = sections({ "0": "<1>The red</1> <2>car</2>", "1": "<1>Hello</1>" });

  it.each([
    [
      "no paragraph changed its mark order",
      { "0": "<1>La</1> <2>voiture</2>", "1": "<1>Salut</1>" },
      false,
    ],
    [
      "one paragraph answered its marks in another order",
      { "0": "<2>voiture</2> <1>rouge</1>", "1": "<1>Salut</1>" },
      true,
    ],
    [
      "the reordered paragraph cannot be decoded",
      { "0": "<2>voiture <1>rouge</1>", "1": "<1>Salut</1>" },
      false,
    ],
    ["the paragraph is missing from the reply", { "1": "<1>Salut</1>" }, false],
  ])("only when %s", (_, answered, reordered) => {
    expect(marksReordered(sent, sections(answered))).toBe(reordered);
  });
});
