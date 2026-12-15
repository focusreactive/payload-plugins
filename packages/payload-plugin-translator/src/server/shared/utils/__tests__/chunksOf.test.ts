import { describe, expect, it } from "vitest";

import { chunksOf } from "../chunksOf.js";

describe("chunksOf", () => {
  it("cuts a list into chunks of at most the size, in order", () => {
    expect(chunksOf([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it("answers no chunk for an empty list", () => {
    expect(chunksOf([], 3)).toEqual([]);
  });

  it("answers one chunk for a list that fits", () => {
    expect(chunksOf([1, 2], 5)).toEqual([[1, 2]]);
  });
});
