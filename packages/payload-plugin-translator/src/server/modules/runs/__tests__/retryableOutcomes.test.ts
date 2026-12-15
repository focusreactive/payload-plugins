import { describe, expect, it } from "vitest";

import { RETRYABLE_OUTCOMES } from "../retryableOutcomes.js";

describe("the outcomes a retry reopens", () => {
  it("are failed and abandoned, in that order", () => {
    expect(RETRYABLE_OUTCOMES).toEqual(["failed", "abandoned"]);
  });

  it("leave out an outcome that settled the work", () => {
    expect(RETRYABLE_OUTCOMES).not.toContain("delivered");
    expect(RETRYABLE_OUTCOMES).not.toContain("cancelled");
  });
});
