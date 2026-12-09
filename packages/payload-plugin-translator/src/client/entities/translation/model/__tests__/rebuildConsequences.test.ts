import { describe, expect, it } from "vitest";

import { BATCH_REBUILD_ITEM, batchRebuildWords, rebuildWords } from "../rebuildConsequences.js";

const ANEW =
  "The whole document is translated anew, even where only some fields are ticked, and its blocks are replaced by the English blocks.";
const SWEEP = /\b(lists?|arrays?|links?|source locales?)\b/iu;

describe("the words of a rebuild from the bar", () => {
  it("asks about one locale and says its edits are lost", () => {
    const words = rebuildWords([{ label: "Nederlands", row: "translated" }], "English", []);

    expect(words).toEqual({
      question: "Rebuild Nederlands from English?",
      consequence: `${ANEW} Edits made in Nederlands are lost.`,
      confirm: "Rebuild Nederlands",
      item: { label: "Rebuild Nederlands from English…", reason: null },
    });
  });

  it("counts several locales and names what each kind of locale loses", () => {
    const words = rebuildWords(
      [
        { label: "Nederlands", row: "translated" },
        { label: "Deutsch", row: "behind" },
        { label: "Français", row: "written-by-hand" },
        { label: "Español", row: "not-translated" },
      ],
      "English",
      []
    );

    expect(words.question).toBe("Rebuild 4 locales from English?");
    expect(words.consequence).toBe(
      `${ANEW} Edits made in Nederlands and Deutsch are lost. Français was written by hand and is replaced. Español has no translation yet.`
    );
    expect(words.confirm).toBe("Rebuild 4 locales");
    expect(words.item).toEqual({ label: "Rebuild 4 locales from English…", reason: null });
  });

  it("speaks of several locales written by hand in the plural", () => {
    const words = rebuildWords(
      [
        { label: "Français", row: "written-by-hand" },
        { label: "Italiano", row: "written-by-hand" },
      ],
      "English",
      []
    );

    expect(words.consequence).toBe(
      `${ANEW} Français and Italiano were written by hand and are replaced.`
    );
  });

  it("offers a not-operable item with its reason when no locale is ticked", () => {
    expect(rebuildWords([], "English", []).item).toEqual({
      label: "Rebuild from English…",
      reason: "Tick a locale to rebuild",
    });
  });

  it("adds what a failed run leaves untranslated, and nothing when no run failed", () => {
    const target = [{ label: "Nederlands", row: "translated" }] as const;

    expect(rebuildWords(target, "English", ["Français", "Español"]).consequence).toBe(
      `${ANEW} Edits made in Nederlands are lost. Starting a new run replaces the failed one — Français and Español stay untranslated.`
    );
    expect(rebuildWords(target, "English", []).consequence).toBe(
      `${ANEW} Edits made in Nederlands are lost.`
    );
  });

  it("uses none of the words an editor does not use", () => {
    const words = rebuildWords(
      [
        { label: "Nederlands", row: "up-to-date" },
        { label: "Français", row: "written-by-hand" },
      ],
      "English",
      ["Español"]
    );
    const empty = rebuildWords([], "English", []);

    for (const text of [
      words.question,
      words.consequence,
      words.confirm,
      words.item.label,
      empty.item.label,
      empty.item.reason ?? "",
    ]) {
      expect(text).not.toMatch(SWEEP);
    }
  });

  it("asks about the picked documents, names the original and says what is lost", () => {
    const words = batchRebuildWords("3 pages", "English");

    expect(words).toEqual({
      question: "Rebuild 3 pages from English?",
      consequence:
        "Every field of each document is translated anew, even where only some are behind, and its blocks are replaced by the English blocks. Edits made in the translations are lost.",
      confirm: "Rebuild 3 pages",
    });
    expect(BATCH_REBUILD_ITEM).toBe("Rebuild from the source…");
  });

  it("keeps the batch words free of the engine's terms", () => {
    const { question, consequence, confirm } = batchRebuildWords("1 page", "English");

    for (const text of [question, consequence, confirm, BATCH_REBUILD_ITEM]) {
      expect(text).not.toMatch(SWEEP);
    }
  });
});
