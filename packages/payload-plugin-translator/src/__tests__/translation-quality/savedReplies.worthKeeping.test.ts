import { describe, expect, it } from "vitest";
import type { Judgement } from "./Judgement.types.js";
import { isWorthKeeping } from "./savedReplies.js";

const judged = (overrides: Partial<Judgement>): Judgement => {
  return {
    verdicts: { p1: [], p2: [], text: [] },
    plainUntouched: true,
    marksReordered: false,
    answer: { kind: "reply", text: '{"marked":{},"plain":{}}' },
    ...overrides,
  };
};

describe("a judged document is worth keeping", () => {
  it("when one field's list of failures is not empty", () => {
    expect(isWorthKeeping(judged({ verdicts: { p1: [], p2: ["no-text"], text: [] } }))).toBe(true);
  });

  it("when the call failed and every field reads call-failed", () => {
    const callFailed = judged({
      verdicts: { p1: ["call-failed"], p2: ["call-failed"], text: ["call-failed"] },
      plainUntouched: false,
      answer: { kind: "error", message: "socket hang up" },
    });

    expect(isWorthKeeping(callFailed)).toBe(true);
  });

  it("when its marks came back in a different order, every field usable", () => {
    expect(isWorthKeeping(judged({ marksReordered: true }))).toBe(true);
  });
});

describe("a judged document is not worth keeping", () => {
  it("when every field is usable and its marks kept their order", () => {
    expect(isWorthKeeping(judged({}))).toBe(false);
  });

  it("when every field is usable and its marks kept their order, though the plain value changed", () => {
    expect(isWorthKeeping(judged({ plainUntouched: false }))).toBe(false);
  });
});
