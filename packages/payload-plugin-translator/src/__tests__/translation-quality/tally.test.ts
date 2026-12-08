import { describe, expect, it } from "vitest";
import { PARAGRAPH_FIELDS, PLAIN_FIELD } from "./corpus.js";
import type { FieldFailure, Judgement, Verdicts } from "./Judgement.types.js";
import { tally } from "./tally.js";

const judged = (failed: Record<string, FieldFailure[]>, plainUntouched: boolean): Judgement => {
  const verdicts: Verdicts = Object.fromEntries(
    [...PARAGRAPH_FIELDS, PLAIN_FIELD].map((field) => [field, failed[field] ?? []])
  );
  return { verdicts, plainUntouched, marksReordered: false, answer: { kind: "reply", text: "" } };
};

describe("a row of the table", () => {
  it("counts failures with no column of their own under other, and a failed call under its own column", () => {
    const answered = judged(
      {
        p1: ["refused"],
        p2: ["too-long", "wrong-kind"],
        p3: ["malformed"],
        p4: ["untranslatable"],
        [PLAIN_FIELD]: ["not-answered"],
      },
      true
    );
    const lost = judged(
      Object.fromEntries(
        [...PARAGRAPH_FIELDS, PLAIN_FIELD].map((field) => [field, ["call-failed"]])
      ),
      false
    );

    expect(tally("gpt-4o-mini", "ja", [answered, lost])).toEqual({
      model: "gpt-4o-mini",
      language: "ja",
      "paragraphs usable": `${PARAGRAPH_FIELDS.length - 4}/${PARAGRAPH_FIELDS.length * 2}`,
      "missing-segment": 0,
      "repeated-segment": 0,
      "unknown-segment": 0,
      malformed: 1,
      "no-text": 0,
      other: 5,
      "call failed": PARAGRAPH_FIELDS.length + 1,
      "plain untouched": "1/2",
    });
  });
});
