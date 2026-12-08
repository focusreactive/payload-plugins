import { describe, expect, it } from "vitest";

import { rebuildConsequences, rebuildWords } from "../rebuildConsequences.js";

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

  it("keeps the bulk panel's words", () => {
    expect(rebuildConsequences("Deutsch")).toBe(
      "Every text is translated again, and blocks that exist only in Deutsch are removed; fields that are not translated keep their values."
    );
  });
});
