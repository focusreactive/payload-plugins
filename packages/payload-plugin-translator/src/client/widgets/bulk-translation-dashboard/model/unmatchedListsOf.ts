import type { ListLocaleState } from "../../../../types/wire/ListTranslationState.js";

export function unmatchedListsOf({
  content,
  unmatchedListCount,
}: Pick<ListLocaleState, "content" | "unmatchedListCount">): number | null {
  if (unmatchedListCount !== undefined) return unmatchedListCount;
  return content.kind === "empty" ? 0 : null;
}
