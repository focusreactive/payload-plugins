"use client";

import { Tag } from "../Tag/index.js";

type NotLinkedTagProps = { count?: number; meaning: string; word?: string };

export function NotLinkedTag({ count, meaning, word = "Not linked" }: NotLinkedTagProps) {
  return <Tag look="inverted" glyph="?" word={word} meaning={meaning} count={count} />;
}
