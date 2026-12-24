import type { ListTranslationState } from "../../../../types/wire/ListTranslationState";
import type { DocumentId, LocaleCode } from "../../../../types/wire/primitives";
import type { UnmatchedSummary } from "./UnmatchedSummary.types";
import { unmatchedListsOf } from "./unmatchedListsOf";

const largestOf = (found: readonly (number | null)[]) => Math.max(0, ...found.map((n) => n ?? 0));

type UnmatchedScope = {
  documents: readonly DocumentId[];
  list: ListTranslationState;
  targets: readonly LocaleCode[];
};

export function unmatchedSummary({ documents, list, targets }: UnmatchedScope): UnmatchedSummary {
  const asked = new Set(documents);
  const ticked = new Set(targets);
  const counts = list.docs
    .filter(({ id }) => asked.has(id))
    .map(({ locales }) =>
      locales.filter(({ locale }) => ticked.has(locale)).map((state) => unmatchedListsOf(state))
    );
  const documentsWithUnmatched = counts.filter((found) => largestOf(found) > 0).length;
  const unchecked = counts.some((found) => found.includes(null));
  return {
    documentsWithUnmatched,
    documentsRead: counts.length,
    mostInOneDocument: Math.max(0, ...counts.map(largestOf)),
    unchecked,
    asks: documentsWithUnmatched > 0 || unchecked,
  };
}
