import { describe, expect, it } from "vitest";

import { unmatchedListsOf } from "../unmatchedListsOf.js";

const FILLED = { kind: "filled", translatedAt: null } as const;
const EMPTY = { kind: "empty" } as const;

describe("the count of lists whose blocks don't match, read with the locale's content", () => {
  it("is the count the server gave, zero included", () => {
    expect(unmatchedListsOf({ content: FILLED, unmatchedListCount: 3 })).toBe(3);
    expect(unmatchedListsOf({ content: FILLED, unmatchedListCount: 0 })).toBe(0);
  });

  it("is zero for an empty locale with no count, since there is nothing to count", () => {
    expect(unmatchedListsOf({ content: EMPTY })).toBe(0);
  });

  it("is unknown for a locale that holds content but came back with no count", () => {
    expect(unmatchedListsOf({ content: FILLED })).toBeNull();
  });
});
