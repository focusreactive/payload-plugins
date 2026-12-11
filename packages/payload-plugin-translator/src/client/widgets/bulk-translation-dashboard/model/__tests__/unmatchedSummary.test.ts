import { describe, expect, it } from "vitest";

import type { ListLocaleState } from "../../../../../types/wire/ListTranslationState.js";
import { unmatchedSummary } from "../unmatchedSummary.js";

const filled = (locale: string, unmatchedListCount?: number): ListLocaleState => ({
  locale,
  content: { kind: "filled", translatedAt: null },
  run: null,
  ...(unmatchedListCount === undefined ? {} : { unmatchedListCount }),
});
const empty = (locale: string): ListLocaleState => ({
  locale,
  content: { kind: "empty" },
  run: null,
});

const listOf = (docs: Record<string, ListLocaleState[]>) => ({
  collection: "pages",
  docs: Object.entries(docs).map(([id, locales]) => ({ id, locales })),
});

describe("how many of the documents to queue hold lists that don't match", () => {
  it("counts a document with such lists in a ticked locale", () => {
    const list = listOf({ "1": [filled("de", 2)] });

    expect(unmatchedSummary({ documents: ["1"], list, targets: ["de"] })).toEqual({
      documentsWithUnmatched: 1,
      documentsRead: 1,
      mostInOneDocument: 2,
      unchecked: false,
      asks: true,
    });
  });

  it("ignores lists in a locale that is not ticked", () => {
    const list = listOf({ "1": [filled("de", 0), filled("fr", 4)] });

    expect(unmatchedSummary({ documents: ["1"], list, targets: ["de"] })).toMatchObject({
      documentsWithUnmatched: 0,
      documentsRead: 1,
      mostInOneDocument: 0,
    });
  });

  it("takes the largest count over the ticked locales, then over the documents", () => {
    const list = listOf({
      "1": [filled("de", 1), filled("fr", 3)],
      "2": [filled("de", 2), filled("fr", 0)],
    });

    expect(unmatchedSummary({ documents: ["1", "2"], list, targets: ["de", "fr"] })).toMatchObject({
      documentsWithUnmatched: 2,
      documentsRead: 2,
      mostInOneDocument: 3,
    });
  });

  it("counts only the documents that have some", () => {
    const list = listOf({ "1": [filled("de", 1)], "2": [filled("de", 0)] });

    expect(unmatchedSummary({ documents: ["1", "2"], list, targets: ["de"] })).toMatchObject({
      documentsWithUnmatched: 1,
      documentsRead: 2,
    });
  });

  it("counts an empty ticked locale as none, with nothing unchecked", () => {
    const list = listOf({ "1": [empty("de")] });

    expect(unmatchedSummary({ documents: ["1"], list, targets: ["de"] })).toEqual({
      documentsWithUnmatched: 0,
      documentsRead: 1,
      mostInOneDocument: 0,
      unchecked: false,
      asks: false,
    });
  });

  it("marks a filled ticked locale with no count as unchecked, not as none", () => {
    const list = listOf({ "1": [filled("de")] });

    expect(unmatchedSummary({ documents: ["1"], list, targets: ["de"] })).toMatchObject({
      documentsWithUnmatched: 0,
      unchecked: true,
      asks: true,
    });
  });

  it("keeps what it did find beside a locale it could not check", () => {
    const list = listOf({ "1": [filled("de", 2), filled("fr")] });

    expect(unmatchedSummary({ documents: ["1"], list, targets: ["de", "fr"] })).toMatchObject({
      documentsWithUnmatched: 1,
      unchecked: true,
    });
  });

  it("looks only at the documents to queue", () => {
    const list = listOf({ "1": [filled("de", 5)], "2": [filled("de", 1)] });

    expect(unmatchedSummary({ documents: ["2"], list, targets: ["de"] })).toMatchObject({
      documentsWithUnmatched: 1,
      documentsRead: 1,
      mostInOneDocument: 1,
    });
  });

  it("is not asked before any read has answered", () => {
    const unread = () => {
      // @ts-expect-error a summary needs the list that was read
      return unmatchedSummary({ documents: ["1"], list: undefined, targets: ["de"] });
    };
    expect(unread).toBeTypeOf("function");
  });
});
