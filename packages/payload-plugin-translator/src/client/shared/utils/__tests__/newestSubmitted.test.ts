import { describe, expect, it } from "vitest";

import { newestSubmitted } from "../newestSubmitted.js";

describe("newestSubmitted", () => {
  it("answers the item with the greatest submittedAt", () => {
    const items = [
      { name: "a", submittedAt: 2 },
      { name: "b", submittedAt: 9 },
      { name: "c", submittedAt: 5 },
    ];
    expect(newestSubmitted(items)?.name).toBe("b");
  });

  it("answers null for no items", () => {
    expect(newestSubmitted([])).toBeNull();
  });
});
