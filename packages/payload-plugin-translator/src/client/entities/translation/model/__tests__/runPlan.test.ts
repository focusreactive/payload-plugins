import { describe, expect, it } from "vitest";

import type { DocumentRunState } from "../../../../../types/wire/DocumentRunState.js";

import type {
  ContentState,
  LocaleState,
  TreeNode,
} from "../../../../../types/wire/DocumentTranslationState.js";
import {
  FIXTURE_DOCUMENT,
  currentVerdicts,
  driftedVerdicts,
} from "../../__tests__/stub-world/scenarios/fixtureDocument.js";
import { emptyDraft, toggledLocale, withLocale } from "../runDraft.js";
import type { LocaleDraft, RunDraft } from "../RunDraft.types.js";
import { runPlanOf } from "../runPlan.js";

const AT = "2026-12-07T09:00:00.000Z";
const NO_ROWS = { unlinkedLists: [], missingRows: [] };
const EVERY = { translate: true, staleness: true };
const fixtureTree = FIXTURE_DOCUMENT.tree;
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

const locale = (code: string, content: ContentState, over: Partial<LocaleState> = {}) => {
  return { locale: code, content, run: null, rows: NO_ROWS, ...over } satisfies LocaleState;
};
const trackedAs = (
  verdicts: Extract<ContentState, { kind: "tracked" }>["verdicts"]
): ContentState => {
  return { kind: "tracked", verdicts, translatedAt: AT, sourceLocale: "en" };
};
const behind = locale("fr", trackedAs(driftedVerdicts()));
const empty = locale("es", { kind: "empty" });
const byHand = locale("nl", { kind: "untracked" });
const upToDate = locale("de", trackedAs(currentVerdicts()));

const plan = (
  locales: LocaleState[],
  draft: RunDraft = emptyDraft(null),
  tree: readonly TreeNode[] = fixtureTree,
  run: DocumentRunState | null = null
) => {
  return runPlanOf({ state: { tree, locales, run }, abilities: EVERY, draft });
};

const fields = (code: string, selection: readonly string[], answers = {}): RunDraft => {
  const entry: LocaleDraft = { kind: "fields", pick: { selection: new Set(selection), answers } };
  return withLocale(emptyDraft(null), code, entry);
};

const tickedCodes = (draft: RunDraft, locales: LocaleState[]) => {
  return plan(locales, draft).ticked.map(({ locale: code }) => code);
};

describe("the run plan's defaults", () => {
  it("ticks a behind row's changed fields, an empty row whole, and nothing of the others", () => {
    const result = plan([behind, empty, byHand, upToDate]);

    expect(result.locales.map(({ locale: code, check }) => [code, check])).toEqual([
      ["fr", "mixed"],
      ["es", "checked"],
      ["nl", "unchecked"],
      ["de", "unchecked"],
    ]);
    expect(
      result.ticked.map(({ locale: code, scope, fields: count }) => [code, scope.kind, count])
    ).toEqual([
      ["fr", "behind", 3],
      ["es", "whole", 8],
    ]);
    expect(result.fields).toBe(11);
  });

  it("offers nothing while a run is live", () => {
    const live = locale(
      "de",
      { kind: "empty" },
      { run: { status: "queued", locales: ["de"], queuedAt: AT } }
    );

    const run: DocumentRunState = {
      status: "queued",
      locales: ["de"],
      queuedAt: AT,
      undelivered: ["de"],
      may: { run: true, cancel: true },
    };
    const result = plan([behind, empty, live], emptyDraft(AT), fixtureTree, run);

    expect(result.live).toBe(true);
    expect(result.locales.map(({ offered }) => offered)).toEqual([false, false, false]);
    expect(result.ticked).toEqual([]);
  });

  it("says every locale is up to date only when every row is", () => {
    expect(plan([upToDate, { ...upToDate, locale: "it" }]).upToDate).toBe(true);
    expect(plan([upToDate, byHand]).upToDate).toBe(false);
  });
});

describe("the scope a ticked locale is sent", () => {
  const allChanged = locale(
    "fr",
    trackedAs(Object.fromEntries(EVERY_LEAF.map((leaf) => [leaf, "drifted" as const])))
  );

  it.each<[string, LocaleState, RunDraft, unknown]>([
    [
      "every field ticked → the whole document",
      byHand,
      fields("nl", EVERY_LEAF),
      { kind: "whole", answers: {} },
    ],
    [
      "a behind row's default → the stale rule",
      behind,
      emptyDraft(null),
      { kind: "behind", answers: {} },
    ],
    [
      "a behind row's default picked back by hand → the stale rule",
      behind,
      fields("fr", ["meta.description", "summary", "sections.b2.body"]),
      { kind: "behind", answers: {} },
    ],
    [
      "any other pick → its leaves in tree order",
      byHand,
      fields("nl", ["meta.description", "title"]),
      { kind: "leaves", addresses: ["title", "meta.description"], answers: {} },
    ],
    [
      "a behind row with one changed field unticked → its leaves",
      behind,
      fields("fr", ["summary", "sections.b2.body"]),
      { kind: "leaves", addresses: ["summary", "sections.b2.body"], answers: {} },
    ],
    [
      "a behind row whose every field changed → the whole document",
      allChanged,
      emptyDraft(null),
      { kind: "whole", answers: {} },
    ],
  ])("%s", (_, row, draft, scope) => {
    const [planned] = plan([row], draft).ticked;

    expect(planned?.scope).toEqual(scope);
  });

  it("leaves out a locale with no field ticked", () => {
    expect(tickedCodes(fields("fr", []), [behind, empty])).toEqual(["es"]);
    expect(plan([behind], fields("fr", [])).locales[0]?.check).toBe("unchecked");
  });

  it("counts a pick against the tree, dropping a field the tree no longer has", () => {
    const [nl] = plan([byHand], fields("nl", ["summary", "gone.away"])).ticked;

    expect(nl).toMatchObject({
      check: "mixed",
      scope: { kind: "leaves", addresses: ["summary"], answers: {} },
      fields: 1,
      total: 8,
    });
  });
});

describe("a locale's checkbox and its fields", () => {
  const toggle = (draft: RunDraft, locales: LocaleState[], code: string): RunDraft => {
    const planned = plan(locales, draft).locales.find(({ locale: each }) => each === code);
    if (!planned) throw new Error(`no ${code} in the plan`);
    return withLocale(draft, code, toggledLocale(planned, fixtureTree));
  };

  it("joins the run once a field is ticked and leaves it once none is", () => {
    expect(tickedCodes(emptyDraft(null), [byHand])).toEqual([]);
    expect(tickedCodes(fields("nl", ["title"]), [byHand])).toEqual(["nl"]);
  });

  it("ticks every field after an untick, not the earlier pick, and drops the earlier answers", () => {
    const picked = fields("nl", ["summary"], { sidebar: "append" });
    const checkOf = (draft: RunDraft) => plan([byHand], draft).locales[0]?.check;

    const all = toggle(picked, [byHand], "nl");
    const unticked = toggle(all, [byHand], "nl");
    const again = toggle(unticked, [byHand], "nl");

    expect([checkOf(picked), checkOf(all), checkOf(unticked)]).toEqual([
      "mixed",
      "checked",
      "unchecked",
    ]);
    expect(plan([byHand], again).locales[0]).toMatchObject({
      check: "checked",
      pick: { selection: new Set(EVERY_LEAF), answers: {} },
      scope: { kind: "whole", answers: {} },
    });
  });

  it("gives a row that holds nothing a plain tick: checked, never mixed, sent whole", () => {
    const [es] = plan([empty]).locales;
    const unticked = toggle(emptyDraft(null), [empty], "es");

    expect(es).toMatchObject({ check: "checked", pick: null, scope: { kind: "whole" } });
    expect(plan([empty], unticked).locales[0]?.check).toBe("unchecked");
    expect(tickedCodes(unticked, [empty])).toEqual([]);
    expect(plan([empty], toggle(unticked, [empty], "es")).ticked[0]?.scope).toEqual({
      kind: "whole",
      answers: {},
    });
  });

  it("gives a tree with no fields a plain tick, unticked by default and sent whole", () => {
    const noFields = (draft: RunDraft) => plan([byHand], draft, []);
    const [nl] = noFields(emptyDraft(null)).locales;
    if (!nl) throw new Error("no nl in the plan");

    const ticked = withLocale(emptyDraft(null), "nl", toggledLocale(nl, []));

    expect(nl).toMatchObject({ check: "unchecked", pick: null });
    expect(noFields(ticked).ticked.map(({ locale: code, scope }) => [code, scope])).toEqual([
      ["nl", { kind: "whole", answers: {} }],
    ]);
  });
});

describe("the lists without links a ticked locale reaches", () => {
  const LIST = { address: "sidebar", sourceRows: 2, targetRows: 3 };
  const listBehind = locale(
    "fr",
    trackedAs({ ...currentVerdicts(), "sidebar.s1.text": "drifted" }),
    {
      rows: { unlinkedLists: [LIST], missingRows: [] },
    }
  );
  const listDefault = ["sidebar.s1.text", "sidebar.s2.text"];

  it("asks for an answer when a behind row's changed fields reach one", () => {
    const [fr] = plan([listBehind]).ticked;

    expect(fr).toMatchObject({ unanswered: true, scope: { kind: "behind" } });
  });

  it("sends the answer beside the stale rule once it is given", () => {
    const [fr] = plan([listBehind], fields("fr", listDefault, { sidebar: "replace" })).ticked;

    expect(fr).toMatchObject({
      unanswered: false,
      scope: { kind: "behind", answers: { sidebar: "replace" } },
    });
  });

  it("sends the answer with the whole document when every field is ticked", () => {
    const [fr] = plan([listBehind], fields("fr", EVERY_LEAF, { sidebar: "append" })).ticked;

    expect(fr?.scope).toEqual({ kind: "whole", answers: { sidebar: "append" } });
  });

  it("does not ask while no ticked field reaches the list", () => {
    const withList = { ...byHand, rows: { unlinkedLists: [LIST], missingRows: [] } };

    expect(plan([withList], fields("nl", ["title"])).locales[0]?.unanswered).toBe(false);
    expect(plan([withList], fields("nl", listDefault)).locales[0]?.unanswered).toBe(true);
  });
});
