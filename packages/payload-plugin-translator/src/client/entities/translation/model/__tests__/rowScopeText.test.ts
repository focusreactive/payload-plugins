import { describe, expect, it } from "vitest";

import { rowScopeText } from "../rowScopeText.js";

describe("what a row says it will get", () => {
  it("names the fields a behind locale updates", () => {
    expect(rowScopeText({ edited: false, scope: { kind: "behind" }, fields: 1, total: 8 })).toBe(
      "Update · 1 field"
    );
    expect(rowScopeText({ edited: false, scope: { kind: "behind" }, fields: 3, total: 8 })).toBe(
      "Update · 3 fields"
    );
  });

  it("names the whole document's size for a locale that goes in whole", () => {
    expect(rowScopeText({ edited: false, scope: { kind: "whole" }, fields: 8, total: 8 })).toBe(
      "Whole document · 8 fields"
    );
  });

  it("counts the pick of an edited tree against the tree", () => {
    const edited = {
      edited: true,
      scope: { kind: "leaves", addresses: ["title", "summary"], answers: {} },
      fields: 2,
      total: 8,
    } as const;

    expect(rowScopeText(edited)).toBe("2 of 8 fields");
  });
});
