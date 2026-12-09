import { describe, expect, it } from "vitest";

import {
  ANSWER_LABEL,
  KEEP_LABEL,
  UNMATCHED_LEGEND,
  batchConsequenceOf,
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
      "3 Don't match: made by hand, so translation skips them until you choose what to do with them."
    );
    expect(unmatchedMeaning(1)).toBe(
      "Doesn't match: made by hand, so translation skips them until you choose what to do with them."
    );
  });

  it("is explained in the legend in the same words", () => {
    expect(UNMATCHED_LEGEND).toBe(
      "Made by hand, so translation skips them until you choose what to do with them."
    );
  });
});

describe("the answers and their consequence", () => {
  it("names the answers by what happens to the blocks", () => {
    expect(ANSWER_LABEL).toEqual({
      append: "Add after them",
      replace: "Replace them",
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

describe("the answers for a batch of documents", () => {
  const scope = {
    pages: 2,
    picked: 3,
    original: "English",
    counted: (count: number) => (count === 1 ? "1 page" : `${count} pages`),
  };

  it("names the keeping answer", () => {
    expect(KEEP_LABEL).toBe("Keep them as they are");
  });

  it("says that keeping leaves such blocks alone, and how many documents hold them", () => {
    expect(batchConsequenceOf("skip", scope)).toBe(
      "Such blocks are in 2 of 3 pages. They stay as they are, and translation skips them."
    );
  });

  it("says that adding translates the original's blocks after them, with repeats", () => {
    expect(batchConsequenceOf("append", scope)).toBe(
      "Such blocks are in 2 of 3 pages. The English blocks are translated and added after them. Expect repeats."
    );
  });

  it("says that replacing swaps them for the translated original's blocks and loses theirs", () => {
    expect(batchConsequenceOf("replace", { ...scope, pages: 1, picked: 1 })).toBe(
      "Such blocks are in 1 of 1 page. They are replaced by the translated English blocks. Blocks made by hand are lost."
    );
  });
});
