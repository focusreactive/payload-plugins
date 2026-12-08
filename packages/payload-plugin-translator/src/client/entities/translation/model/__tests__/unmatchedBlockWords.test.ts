import { describe, expect, it } from "vitest";

import {
  ANSWER_LABEL,
  consequenceOf,
  unansweredReason,
  unmatchedMeaning,
  unmatchedTag,
} from "../unmatchedBlockWords.js";

describe("the tag for blocks that don't match the original", () => {
  it("reads Doesn't match for one block, with no count", () => {
    expect(unmatchedTag(1)).toEqual({ count: undefined, word: "Doesn't match" });
  });

  it("leads with the count for more", () => {
    expect(unmatchedTag(3)).toEqual({ count: 3, word: "Don't match" });
  });

  it("is spoken in the same words", () => {
    expect(unmatchedMeaning(3)).toBe(
      "3 Don't match: blocks made by hand, left alone until you choose."
    );
    expect(unmatchedMeaning(1)).toBe(
      "Doesn't match: blocks made by hand, left alone until you choose."
    );
  });
});

describe("the answers and their consequence", () => {
  it("names the answers by what happens to the blocks", () => {
    expect(ANSWER_LABEL).toEqual({
      append: "Add the original's blocks after them",
      replace: "Replace them with the original's blocks",
    });
  });

  it("states adding with the real counts", () => {
    expect(consequenceOf("append", { sourceRows: 2, targetRows: 3 }, "English")).toBe(
      "2 English blocks are translated and added after these 3. Expect repeats."
    );
  });

  it("states replacing with the real counts", () => {
    expect(consequenceOf("replace", { sourceRows: 2, targetRows: 3 }, "English")).toBe(
      "These 3 blocks are replaced by the 2 translated English blocks. Blocks made by hand are lost."
    );
  });

  it("says why Translate waits", () => {
    expect(unansweredReason("Nederlands")).toBe(
      "Choose what to do with the blocks that don't match in Nederlands."
    );
  });
});
