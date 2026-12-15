import { describe, expect, it } from "vitest";

import { clearedByRequeue, clearedByRestart } from "../progressColumns.js";

describe("the progress columns", () => {
  it("a restart clears the ending and keeps the start", () => {
    expect(Object.keys(clearedByRestart).sort()).toEqual(["error", "outcome", "settledAt"]);
    expect(Object.values(clearedByRestart).every((value) => value === null)).toBe(true);
  });

  it("a requeue clears the ending, the start and the attempts", () => {
    expect(Object.keys(clearedByRequeue).sort()).toEqual([
      "attempts",
      "error",
      "outcome",
      "settledAt",
      "startedAt",
    ]);
    expect(Object.values(clearedByRequeue).every((value) => value === null)).toBe(true);
  });

  it("a requeue clears everything a restart does", () => {
    expect(clearedByRequeue).toMatchObject(clearedByRestart);
  });
});
