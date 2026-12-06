import { describe, expect, it } from "vitest";

import type { TranslationOutput } from "../../../domain/translation-providers/index.js";
import type { CallPlan, PlannedValue } from "../CallPlan.types.js";
import { mergeAnswers } from "../mergeAnswers.js";

const whole = (index: number, text: string): PlannedValue => {
  return {
    textMapIndex: index,
    partIndex: 0,
    partCount: 1,
    value: { kind: "text", text },
  };
};

const answer = (text: string) => {
  return { kind: "text" as const, text };
};

const cutPart = (partIndex: number, text: string): PlannedValue => {
  return {
    textMapIndex: 2,
    partIndex,
    partCount: 2,
    value: { kind: "text", text },
  };
};

describe("mergeAnswers", () => {
  it("puts every answer back under the index it came from, whichever call carried it", () => {
    const plan: CallPlan = {
      calls: [
        { values: [whole(0, "a"), whole(1, "b")] },
        { values: [whole(2, "c"), whole(3, "d")] },
      ],
      tooLargeToSend: [],
    };
    const outputs: TranslationOutput[] = [
      { 0: answer("A"), 1: answer("B") },
      { 0: answer("C"), 1: answer("D") },
    ];

    expect(mergeAnswers(plan, outputs)).toEqual({
      0: answer("A"),
      1: answer("B"),
      2: answer("C"),
      3: answer("D"),
    });
  });

  it("drops a key the call was never sent", () => {
    const plan: CallPlan = { calls: [{ values: [whole(5, "a")] }], tooLargeToSend: [] };
    const outputs: TranslationOutput[] = [{ 0: answer("A"), 7: answer("nobody asked") }];

    expect(mergeAnswers(plan, outputs)).toEqual({ 5: answer("A") });
  });

  it("leaves an unanswered index out, so its leaf keeps its source text", () => {
    const plan: CallPlan = {
      calls: [{ values: [whole(0, "a"), whole(1, "b")] }],
      tooLargeToSend: [],
    };

    expect(mergeAnswers(plan, [{ 0: answer("A") }])).toEqual({ 0: answer("A") });
  });

  it("treats a call that answered nothing as a call that answered nothing", () => {
    const plan: CallPlan = {
      calls: [{ values: [whole(0, "a")] }, { values: [whole(1, "b")] }],
      tooLargeToSend: [],
    };

    expect(mergeAnswers(plan, [undefined, { 0: answer("B") }])).toEqual({ 1: answer("B") });
  });

  it("rejoins a value whose parts were carried by different calls", () => {
    const plan: CallPlan = {
      calls: [{ values: [cutPart(0, "first. ")] }, { values: [cutPart(1, "second.")] }],
      tooLargeToSend: [],
    };

    expect(mergeAnswers(plan, [{ 0: answer("erste. ") }, { 0: answer("zweite.") }])).toEqual({
      2: answer("erste. zweite."),
    });
  });

  it("leaves a half-answered cut value out entirely", () => {
    const plan: CallPlan = {
      calls: [{ values: [cutPart(0, "first. ")] }, { values: [cutPart(1, "second.")] }],
      tooLargeToSend: [],
    };

    expect(mergeAnswers(plan, [{ 0: answer("erste. ") }, undefined])).toEqual({});
  });

  it("merges nothing from an empty plan", () => {
    expect(mergeAnswers({ calls: [], tooLargeToSend: [] }, [])).toEqual({});
  });
});
