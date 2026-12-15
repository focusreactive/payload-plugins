import { describe, expect, it } from "vitest";

import { REASONS, markFailureReason, readFailureReason, storedReasonOf } from "../failureReason.js";

describe("REASONS", () => {
  it("names every reason", () => {
    expect([...REASONS].sort()).toEqual(
      [
        "source-unreadable",
        "model-unavailable",
        "permission-denied",
        "requester-missing",
        "permission-check-failed",
        "service-no-answer",
        "service-unreachable",
        "translation-damaged",
        "translation-incomplete",
        "translation-not-configured",
        "rate-limited",
        "service-error",
        "service-timed-out",
      ].sort()
    );
  });
});

describe("markFailureReason / readFailureReason", () => {
  for (const reason of REASONS) {
    it(`round-trips "${reason}"`, () => {
      expect(readFailureReason(markFailureReason(reason, "some detail"))).toBe(reason);
    });
  }

  it("keeps the detail in the message it produces", () => {
    expect(markFailureReason("model-unavailable", "the model gpt-x is unavailable")).toContain(
      "the model gpt-x is unavailable"
    );
  });

  it("reads back null from an unmarked message", () => {
    expect(readFailureReason("429 rate limit exceeded")).toBeNull();
  });

  it("reads back null when the marker is not at the start", () => {
    const marked = markFailureReason("model-unavailable", "detail");
    expect(readFailureReason(`429 rate limit exceeded — ${marked}`)).toBeNull();
  });

  it("reads back null for a marker naming a reason that does not exist", () => {
    const marked = markFailureReason("model-unavailable", "detail");
    expect(readFailureReason(marked.replace("model-unavailable", "not-a-real-reason"))).toBeNull();
  });

  it("reads back null from an empty message", () => {
    expect(readFailureReason("")).toBeNull();
  });
});

describe("storedReasonOf", () => {
  for (const reason of REASONS) {
    it(`reads the stored code "${reason}"`, () => {
      expect(storedReasonOf(reason)).toBe(reason);
    });
  }

  it.each([
    ["nothing stored", null],
    ["an empty string", ""],
    ["an old sentence", "The translation service did not respond. Try again in a moment."],
    ["the old marker form", "[translator:service-no-answer] upstream detail"],
    ["a reason in another case", "Rate-Limited"],
    ["a reason with padding", " rate-limited "],
    ["a name that is not a reason", "toString"],
  ])("answers null for %s", (_name, stored) => {
    expect(storedReasonOf(stored)).toBeNull();
  });
});
