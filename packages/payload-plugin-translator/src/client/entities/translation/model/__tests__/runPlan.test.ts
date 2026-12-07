import { describe, expect, it } from "vitest";

import type {
  ContentState,
  LocaleState,
} from "../../../../../types/wire/DocumentTranslationState.js";
import {
  FIXTURE_DOCUMENT,
  driftedVerdicts,
} from "../../__tests__/stub-world/scenarios/fixtureDocument.js";
import { emptyDraft, withPickTicked, withTick } from "../runDraft.js";
import { runPlanOf } from "../runPlan.js";

const AT = "2026-12-07T09:00:00.000Z";
const NO_ROWS = { unlinkedLists: [], missingRows: [] };
const EVERY = { translate: true, staleness: true };
const tree = FIXTURE_DOCUMENT.tree;

const locale = (code: string, content: ContentState, over: Partial<LocaleState> = {}) => {
  return { locale: code, content, run: null, rows: NO_ROWS, ...over } satisfies LocaleState;
};
const behind = locale("fr", {
  kind: "tracked",
  verdicts: driftedVerdicts(),
  translatedAt: AT,
  sourceLocale: "en",
});
const empty = locale("es", { kind: "empty" });
const byHand = locale("nl", { kind: "untracked" });

const plan = (locales: LocaleState[], draft = emptyDraft(null)) => {
  return runPlanOf({ state: { tree, locales }, abilities: EVERY, draft });
};

describe("the run plan", () => {
  it("ticks behind and empty locales by default and sums what each sends", () => {
    const { ticked, fields } = plan([behind, empty, byHand]);

    expect(
      ticked.map(({ locale: code, scope, fields: count }) => [code, scope.kind, count])
    ).toEqual([
      ["fr", "behind", 3],
      ["es", "whole", 8],
    ]);
    expect(fields).toBe(11);
  });

  it("offers nothing while a run is live", () => {
    const live = locale(
      "de",
      { kind: "empty" },
      { run: { status: "queued", locales: ["de"], queuedAt: AT } }
    );

    const result = plan([behind, empty, live]);

    expect(result.live).toBe(true);
    expect(result.locales.map(({ offer }) => offer.kind)).toEqual(["none", "none", "none"]);
    expect(result.ticked).toEqual([]);
  });

  it("sends an edited pick as its leaves, counted against the tree", () => {
    const draft = withPickTicked(emptyDraft(null), {
      locale: "nl",
      pick: { selection: new Set(["summary", "gone.away"]), answers: {} },
      defaultTicked: false,
    });

    const [nl] = plan([byHand], draft).ticked;

    expect(nl).toMatchObject({
      edited: true,
      scope: { kind: "leaves", addresses: ["summary"], answers: {} },
      fields: 1,
      total: 8,
    });
  });

  it("reads a pick whose only change is a field the tree no longer has as unedited", () => {
    const draft = withPickTicked(emptyDraft(null), {
      locale: "nl",
      pick: { selection: new Set(["gone.away"]), answers: {} },
      defaultTicked: false,
    });

    expect(plan([byHand], draft).locales[0]).toMatchObject({
      edited: false,
      scope: { kind: "whole" },
    });
  });

  it("keeps an unticked row out of the run and its total", () => {
    const draft = withTick(emptyDraft(null), { locale: "es", ticked: false, defaultTicked: true });

    expect(plan([behind, empty], draft).ticked.map(({ locale: code }) => code)).toEqual(["fr"]);
  });

  it("asks for a list answer only once an edited pick reaches the list", () => {
    const withList = {
      ...byHand,
      rows: {
        unlinkedLists: [{ address: "sidebar", sourceRows: 2, targetRows: 3 }],
        missingRows: [],
      },
    };
    const reaching = withPickTicked(emptyDraft(null), {
      locale: "nl",
      pick: { selection: new Set(["sidebar.s1.text", "sidebar.s2.text"]), answers: {} },
      defaultTicked: false,
    });

    expect(plan([withList]).locales[0]?.unanswered).toBe(false);
    expect(plan([withList], reaching).locales[0]?.unanswered).toBe(true);
  });
});
