import { describe, expect, it } from "vitest";

import { chunksOf } from "../chunksOf.js";

describe("chunksOf", () => {
  it("splits in order, the last chunk holding the remainder", () => {
    expect(chunksOf([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it("keeps a list that fits in one chunk", () => {
    expect(chunksOf([1, 2], 100)).toEqual([[1, 2]]);
  });

  it("gives no chunk for no items", () => {
    expect(chunksOf([], 100)).toEqual([]);
  });
});
