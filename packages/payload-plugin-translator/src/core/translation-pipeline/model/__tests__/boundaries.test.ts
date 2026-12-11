import { describe, expect, it } from "vitest";

import type { TranslatableValue } from "../../../domain/translation-providers/index.js";
import { cutValue, sentenceParts, wordParts } from "../boundaries.js";

const textOf = (value: TranslatableValue): string => {
  return value.kind === "text"
    ? value.text
    : value.segments.map((segment) => segment.text ?? "").join("");
};

const sentences = (count: number): string => {
  return Array.from(
    { length: count },
    (_, i) => `This is sentence number ${i} of the sample text.`
  ).join(" ");
};

describe("sentenceParts", () => {
  it("keeps every character, so the parts rejoin to the source", () => {
    const text = sentences(6);
    expect(sentenceParts(text, "en").join("")).toBe(text);
  });

  it("cuts an abbreviation where the platform cuts it", () => {
    expect(sentenceParts("Dr. Smith paid. Then he left.", "en")[0]).toBe("Dr. ");
  });
});

describe("wordParts", () => {
  it("keeps every character, so the parts rejoin to the source", () => {
    const text = sentences(3);
    expect(wordParts(text, "en").join("")).toBe(text);
  });

  it("answers one part for a text with no boundary inside it", () => {
    expect(wordParts("x".repeat(50), "en")).toEqual(["x".repeat(50)]);
  });
});

describe("cutValue", () => {
  it("cuts a long text value at sentence boundaries", () => {
    const text = sentences(10);
    const parts = cutValue({ kind: "text", text }, "en", 100);

    expect(parts).toBeDefined();
    expect(parts?.length).toBeGreaterThan(1);
    for (const part of parts ?? []) expect(textOf(part).length).toBeLessThanOrEqual(100);
    expect((parts ?? []).map(textOf).join("")).toBe(text);
  });

  it("descends to word boundaries when one sentence is longer than the ceiling", () => {
    const text = `${Array.from({ length: 60 }, (_, i) => `word${i}`).join(" ")}.`;
    const parts = cutValue({ kind: "text", text }, "en", 100);

    expect(parts).toBeDefined();
    expect(parts?.length).toBeGreaterThan(1);
    for (const part of parts ?? []) expect(textOf(part).length).toBeLessThanOrEqual(100);
    expect((parts ?? []).map(textOf).join("")).toBe(text);
  });

  it("gives up on a single word longer than the ceiling", () => {
    expect(cutValue({ kind: "text", text: "x".repeat(300) }, "en", 100)).toBeUndefined();
  });

  it("cuts an unformatted paragraph, which carries one text-bearing segment", () => {
    const text = sentences(10);
    const parts = cutValue({ kind: "segments", segments: [{ id: 7, text }] }, "en", 100);

    expect(parts).toBeDefined();
    expect(parts?.length).toBeGreaterThan(1);
    for (const part of parts ?? []) {
      expect(part.kind).toBe("segments");
      expect(textOf(part).length).toBeLessThanOrEqual(100);
    }
    expect((parts ?? []).map(textOf).join("")).toBe(text);
  });

  it("gives up on a paragraph whose cut would need a formatting-run boundary", () => {
    const value: TranslatableValue = {
      kind: "segments",
      segments: [
        { id: 0, text: "x".repeat(80) },
        { id: 1, text: "y".repeat(80) },
        { id: 2, text: "z".repeat(80) },
      ],
    };

    expect(cutValue(value, "en", 100)).toBeUndefined();
  });

  it("cuts under a locale code the host spells its own way", () => {
    const text = sentences(10);
    const parts = cutValue({ kind: "text", text }, "en_US", 100);

    expect(parts).toBeDefined();
    expect((parts ?? []).map(textOf).join("")).toBe(text);
  });

  it("gives up on a paragraph whose placeholder sibling a rebuild would drop", () => {
    const value: TranslatableValue = {
      kind: "segments",
      segments: [
        { id: 0, text: sentences(10) },
        { id: 1, text: null },
      ],
    };

    expect(cutValue(value, "en", 100)).toBeUndefined();
  });

  it("strands a separator rather than break the ceiling, and still rejoins exactly", () => {
    const text = `${"a".repeat(50)} ${"b".repeat(50)}`;
    const parts = cutValue({ kind: "text", text }, "en", 50);

    expect(parts).toBeDefined();
    for (const part of parts ?? []) expect(textOf(part).length).toBeLessThanOrEqual(50);
    expect((parts ?? []).map(textOf).join("")).toBe(text);
  });

  it("leaves a value that already fits alone", () => {
    expect(cutValue({ kind: "text", text: "short" }, "en", 100)).toEqual([
      { kind: "text", text: "short" },
    ]);
  });
});
