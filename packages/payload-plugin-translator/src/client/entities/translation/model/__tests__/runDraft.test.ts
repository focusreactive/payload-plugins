import { describe, expect, it } from "vitest";

import type { DocumentRunState } from "../../../../../types/wire/DocumentRunState.js";
import { FIXTURE_DOCUMENT } from "../../__tests__/stub-world/scenarios/fixtureDocument.js";
import { draftUnder, emptyDraft, runKeyOf, toggledLocale, withLocale } from "../runDraft.js";

const AT = "2026-12-07T09:00:00.000Z";
const LATER = "2026-12-07T10:00:00.000Z";
const tree = FIXTURE_DOCUMENT.tree;
const EVERY_LEAF = [
  "title",
  "summary",
  "sections.b1.heading",
  "sections.b1.lead",
  "sections.b2.body",
  "sidebar.s1.text",
  "sidebar.s2.text",
  "meta.description",
];
const pick = { selection: new Set(["title"]), answers: { sidebar: "append" as const } };

const run = (status: DocumentRunState["status"], queuedAt = AT): DocumentRunState => {
  const covers = {
    locales: ["de"],
    queuedAt,
    undelivered: ["de"],
    may: { run: true, cancel: true },
  };
  if (status === "failed") return { status, ...covers, failedLocale: "de", message: "no" };
  if (status === "running") return { status, ...covers, current: "de" };
  return { status, ...covers };
};

describe("the run draft", () => {
  it("holds one entry per locale, the latest replacing the earlier", () => {
    const picked = withLocale(emptyDraft(null), "nl", { kind: "fields", pick });
    const plain = withLocale(picked, "es", { kind: "whole", ticked: false });
    const replaced = withLocale(plain, "nl", { kind: "whole", ticked: true });

    expect(plain.locales).toEqual({
      nl: { kind: "fields", pick },
      es: { kind: "whole", ticked: false },
    });
    expect(replaced.locales.nl).toEqual({ kind: "whole", ticked: true });
  });

  it("starts over when the live run changes, and keeps everything while it does not", () => {
    const edited = withLocale(emptyDraft(null), "nl", { kind: "fields", pick });

    expect(draftUnder(edited, null)).toBe(edited);
    expect(draftUnder(edited, AT)).toEqual(emptyDraft(AT));
    expect(draftUnder({ ...edited, runKey: AT }, LATER)).toEqual(emptyDraft(LATER));
  });
});

describe("a click on a locale's own checkbox", () => {
  it("flips a plain locale's tick", () => {
    expect(toggledLocale({ check: "checked", pick: null }, tree)).toEqual({
      kind: "whole",
      ticked: false,
    });
    expect(toggledLocale({ check: "unchecked", pick: null }, tree)).toEqual({
      kind: "whole",
      ticked: true,
    });
  });

  it("unticks every field of a checked locale and forgets its list answers", () => {
    const all = { selection: new Set(EVERY_LEAF), answers: { sidebar: "replace" as const } };

    const next = toggledLocale({ check: "checked", pick: all }, tree);

    expect(next).toEqual({ kind: "fields", pick: { selection: new Set(), answers: {} } });
  });

  it.each(["mixed", "unchecked"] as const)(
    "ticks every field of a %s locale, keeping the answers already given",
    (check) => {
      const next = toggledLocale({ check, pick }, tree);

      expect(next).toEqual({
        kind: "fields",
        pick: { selection: new Set(EVERY_LEAF), answers: { sidebar: "append" } },
      });
    }
  );
});

describe("the live run's key", () => {
  it("is the queued time of a queued or running run", () => {
    expect(runKeyOf(run("queued"))).toBe(AT);
    expect(runKeyOf(run("running", LATER))).toBe(LATER);
  });

  it("is null when no run is live", () => {
    expect(runKeyOf(null)).toBeNull();
    expect(runKeyOf(run("failed"))).toBeNull();
  });
});
