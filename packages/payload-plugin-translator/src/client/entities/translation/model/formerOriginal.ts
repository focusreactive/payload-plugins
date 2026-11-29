import type { ContentState } from "../../../../types/wire/DocumentTranslationState.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";

/**
 * The locale a target was last translated from, when that is no longer the original — the sign
 * it should be retranslated from the current one.
 */
export type FormerOriginalOf = (content: ContentState, original: LocaleCode) => LocaleCode | null;

export const formerOriginalOf: FormerOriginalOf = (content, original) => {
  if (content.kind !== "tracked" || content.sourceLocale === original) return null;
  return content.sourceLocale;
};
