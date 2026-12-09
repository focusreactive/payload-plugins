import { describe, expect, it } from "vitest";

import { rowScopeText } from "../rowScopeText.js";

describe("what a row says it will get", () => {
  it.each([
    [0, 8, "0 of 8 fields"],
    [3, 8, "3 of 8 fields"],
    [8, 8, "8 of 8 fields"],
    [1, 1, "1 of 1 fields"],
  ])("counts %i ticked fields of %i", (fields, total, text) => {
    expect(rowScopeText({ fields, total })).toBe(text);
  });

  it("names the whole document when the tree has no fields to count", () => {
    expect(rowScopeText({ fields: 0, total: 0 })).toBe("Whole document");
  });
});
