"use client";

import { unmatchedMeaning, unmatchedTag } from "../../model/unmatchedBlockWords.js";
import { Tag } from "../Tag/index.js";

export function UnmatchedTag({ blocks }: { blocks: number }) {
  const { count, word } = unmatchedTag(blocks);
  return (
    <Tag look="inverted" glyph="?" word={word} meaning={unmatchedMeaning(blocks)} count={count} />
  );
}
