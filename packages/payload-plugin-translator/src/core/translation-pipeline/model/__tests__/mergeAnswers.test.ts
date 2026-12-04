import { describe, expect, it } from "vitest";

import type { TranslationOutput } from "../../../domain/translation-providers/index.js";
import type { CallPlan, PlannedValue } from "../CallPlan.js";
import { mergeAnswers } from "../mergeAnswers.js";

const whole = (index: number, text: string): PlannedValue => ({
  index,
  part: 0,
  ofParts: 1,
  value: { kind: "text", text },
});

const answer = (text: string) => ({ kind: "text" as const, text });

describe("mergeAnswers", () => {
  it("puts every answer back under the index it came from, whichever call carried it", () => {
    const plan: CallPlan = {
      calls: [
        { values: [whole(0, "a"), whole(1, "b")] },
        { values: [whole(2, "c"), whole(3, "d")] },
      ],
      oversized: [],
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
    const plan: CallPlan = { calls: [{ values: [whole(5, "a")] }], oversized: [] };
    const outputs: TranslationOutput[] = [{ 0: answer("A"), 7: answer("nobody asked") }];

    expect(mergeAnswers(plan, outputs)).toEqual({ 5: answer("A") });
  });

  it("leaves an unanswered index out, so its leaf keeps its source text", () => {
    const plan: CallPlan = { calls: [{ values: [whole(0, "a"), whole(1, "b")] }], oversized: [] };

    expect(mergeAnswers(plan, [{ 0: answer("A") }])).toEqual({ 0: answer("A") });
  });

  it("treats a call that answered nothing as a call that answered nothing", () => {
    const plan: CallPlan = {
      calls: [{ values: [whole(0, "a")] }, { values: [whole(1, "b")] }],
      oversized: [],
    };

    expect(mergeAnswers(plan, [undefined, { 0: answer("B") }])).toEqual({ 1: answer("B") });
  });

  it("rejoins a value whose parts were carried by different calls", () => {
    const part = (part: number, text: string): PlannedValue => ({
      index: 2,
      part,
      ofParts: 2,
      value: { kind: "text", text },
    });
    const plan: CallPlan = {
      calls: [{ values: [part(0, "first. ")] }, { values: [part(1, "second.")] }],
      oversized: [],
    };

    expect(mergeAnswers(plan, [{ 0: answer("erste. ") }, { 0: answer("zweite.") }])).toEqual({
      2: answer("erste. zweite."),
    });
  });

  it("leaves a half-answered cut value out entirely", () => {
    const part = (part: number, text: string): PlannedValue => ({
      index: 2,
      part,
      ofParts: 2,
      value: { kind: "text", text },
    });
    const plan: CallPlan = {
      calls: [{ values: [part(0, "first. ")] }, { values: [part(1, "second.")] }],
      oversized: [],
    };

    expect(mergeAnswers(plan, [{ 0: answer("erste. ") }, undefined])).toEqual({});
  });

  it("merges nothing from an empty plan", () => {
    expect(mergeAnswers({ calls: [], oversized: [] }, [])).toEqual({});
  });
});
