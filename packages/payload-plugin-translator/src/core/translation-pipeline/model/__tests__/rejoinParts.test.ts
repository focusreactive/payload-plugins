import { describe, expect, it } from "vitest";

import type { TranslatedValue } from "../../../domain/translation-providers/index.js";
import type { PlannedValue } from "../CallPlan.types.js";
import { rejoinParts } from "../rejoinParts.js";

const textPiece = (index: number, part: number, partCount: number, text: string): PlannedValue => {
  return {
    textMapIndex: index,
    partIndex: part,
    partCount,
    value: { kind: "text", text },
  };
};

const answered = (text: string): TranslatedValue => {
  return { kind: "text", text };
};

const segmentPiece = (partIndex: number, text: string): PlannedValue => {
  return {
    textMapIndex: 4,
    partIndex,
    partCount: 2,
    value: { kind: "segments", segments: [{ id: 9, text }] },
  };
};

const segmentAnswer = (text: string): TranslatedValue => {
  return {
    kind: "segments",
    segments: [{ id: 9, text }],
  };
};

describe("rejoinParts", () => {
  it("passes a whole value through untouched", () => {
    const piece = textPiece(0, 0, 1, "hello");
    expect(rejoinParts([{ piece, answer: answered("hallo") }])).toEqual({
      kind: "text",
      text: "hallo",
    });
  });

  it("answers nothing for a value nobody answered", () => {
    expect(
      rejoinParts([{ piece: textPiece(0, 0, 1, "hello"), answer: undefined }])
    ).toBeUndefined();
  });

  it("joins the parts of a cut value in part order", () => {
    const parts = [
      { piece: textPiece(0, 1, 3, "second. "), answer: answered("zweite. ") },
      { piece: textPiece(0, 0, 3, "first. "), answer: answered("erste. ") },
      { piece: textPiece(0, 2, 3, "third."), answer: answered("dritte.") },
    ];

    expect(rejoinParts(parts)).toEqual({ kind: "text", text: "erste. zweite. dritte." });
  });

  it("keeps the whole value in its source language when one part is missing", () => {
    const parts = [
      { piece: textPiece(0, 0, 3, "first. "), answer: answered("erste. ") },
      { piece: textPiece(0, 1, 3, "second. "), answer: undefined },
      { piece: textPiece(0, 2, 3, "third."), answer: answered("dritte.") },
    ];

    expect(rejoinParts(parts)).toBeUndefined();
  });

  it("answers nothing when fewer parts came back than the value was cut into", () => {
    const parts = [{ piece: textPiece(0, 0, 3, "first. "), answer: answered("erste. ") }];
    expect(rejoinParts(parts)).toBeUndefined();
  });

  it("restores a separator the model trimmed off a seam", () => {
    const parts = [
      { piece: textPiece(0, 0, 2, "first sentence. "), answer: answered("erster Satz.") },
      { piece: textPiece(0, 1, 2, "second."), answer: answered("zweiter.") },
    ];

    expect(rejoinParts(parts)).toEqual({ kind: "text", text: "erster Satz. zweiter." });
  });

  it("invents no separator where the source had none", () => {
    const parts = [
      { piece: textPiece(0, 0, 2, "abc"), answer: answered("ABC") },
      { piece: textPiece(0, 1, 2, "def"), answer: answered("DEF") },
    ];

    expect(rejoinParts(parts)).toEqual({ kind: "text", text: "ABCDEF" });
  });

  it("rejoins a cut paragraph into one segment under its own id", () => {
    const result = rejoinParts([
      { piece: segmentPiece(0, "first. "), answer: segmentAnswer("erste. ") },
      { piece: segmentPiece(1, "second."), answer: segmentAnswer("zweite.") },
    ]);

    expect(result).toEqual({ kind: "segments", segments: [{ id: 9, text: "erste. zweite." }] });
  });

  it("keeps the reason a provider gave for refusing one part", () => {
    const parts = [
      { piece: textPiece(0, 0, 2, "first. "), answer: answered("erste. ") },
      {
        piece: textPiece(0, 1, 2, "second."),
        answer: { kind: "failed", code: "refused", message: "policy" } as TranslatedValue,
      },
    ];

    expect(rejoinParts(parts)).toEqual({ kind: "failed", code: "refused", message: "policy" });
  });

  it("calls it the wrong kind when a part came back shaped unlike what was sent", () => {
    const parts = [
      { piece: textPiece(0, 0, 2, "first. "), answer: answered("erste. ") },
      {
        piece: textPiece(0, 1, 2, "second."),
        answer: { kind: "segments", segments: [{ id: 0, text: "zweite." }] } as TranslatedValue,
      },
    ];

    expect(rejoinParts(parts)).toEqual({ kind: "failed", code: "wrong-kind" });
  });

  it("restores a separator the source had as a newline, not as a space", () => {
    const parts = [
      { piece: textPiece(0, 0, 2, "first line.\n"), answer: answered("erste Zeile.") },
      { piece: textPiece(0, 1, 2, "second."), answer: answered("zweite.") },
    ];

    expect(rejoinParts(parts)).toEqual({ kind: "text", text: "erste Zeile.\nzweite." });
  });

  it("does not double a separator the model kept", () => {
    const parts = [
      { piece: textPiece(0, 0, 2, "first. "), answer: answered("erste. ") },
      { piece: textPiece(0, 1, 2, "second."), answer: answered("zweite.") },
    ];

    expect(rejoinParts(parts)).toEqual({ kind: "text", text: "erste. zweite." });
  });

  it("restores a separator the cut left at the start of the next part", () => {
    const parts = [
      { piece: textPiece(0, 0, 2, "first"), answer: answered("erste") },
      { piece: textPiece(0, 1, 2, " second"), answer: answered("zweite") },
    ];

    expect(rejoinParts(parts)).toEqual({ kind: "text", text: "erste zweite" });
  });
});
