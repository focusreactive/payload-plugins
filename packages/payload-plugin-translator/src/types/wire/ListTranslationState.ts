import type { DocumentId, IsoDateTime, LocaleCode } from "./primitives.js";
import type { RunState } from "./RunState.js";

export const MOST_IDS_A_PAGE_MAY_ASK_ABOUT = 100;

export type ListLocaleState = {
  locale: LocaleCode;
  content: { kind: "empty" } | { kind: "filled"; translatedAt: IsoDateTime | null };
  run: RunState | null;
  /**
   * Lists in this locale with rows linked to no original row.
   * Absent means not counted (no `unmatched=1`, an empty locale, or a failed count), never zero.
   */
  unmatchedListCount?: number;
};

export type ListDocumentState = {
  id: DocumentId;
  locales: readonly ListLocaleState[];
};

export type ListTranslationState = {
  collection: string;
  /**
   * Only the requested ids the caller may read; any other id is absent, not an error.
   */
  docs: readonly ListDocumentState[];
};
