import { describe, expect, it } from "vitest";

import type { DocumentRunState } from "../../../../../types/wire/DocumentRunState.js";
import type { LocaleState } from "../../../../../types/wire/DocumentTranslationState.js";
import type { RunState } from "../../../../../types/wire/RunState.js";
import type { BarInput, BarState, IdleBarState } from "../BarState.types.js";
import { barStateOf } from "../barState.js";
import type { PlannedLocale, RunPlan } from "../RunPlan.types.js";

const AT = "2026-11-01T09:00:00.000Z";
const EARLIER = "2026-10-30T09:00:00.000Z";
const LIST = "blocks";
const RUN = ["fr", "de", "it"];

const queuedRun: DocumentRunState = {
  status: "queued",
  locales: RUN,
  queuedAt: AT,
  undelivered: ["de", "it"],
  may: { run: true, cancel: true },
};
const runningRun: DocumentRunState = {
  status: "running",
  locales: RUN,
  queuedAt: AT,
  undelivered: ["de", "it"],
  may: { run: true, cancel: true },
  current: "de",
};
const failedRun: DocumentRunState = {
  status: "failed",
  locales: RUN,
  queuedAt: AT,
  undelivered: ["de", "it"],
  may: { run: true, cancel: true },
  failedLocale: "de",
  message: "Quota exceeded",
};

const state = (locale: string, run: RunState | null): LocaleState => {
  return { locale, content: { kind: "empty" }, run, rows: { unlinkedLists: [], missingRows: [] } };
};

const planned = (locale: string, over: Partial<PlannedLocale>): PlannedLocale => {
  return {
    locale,
    row: "not-translated",
    offered: true,
    check: "checked",
    pick: null,
    unanswered: false,
    scope: { kind: "whole", answers: {} },
    fields: 4,
    total: 4,
    ...over,
  };
};

const whole = (locale: string, fields: number, ticked = true): PlannedLocale => {
  return planned(locale, { check: ticked ? "checked" : "unchecked", fields, total: fields });
};

const notOffered = (locale: string): PlannedLocale => {
  return planned(locale, { offered: false, check: "unchecked", fields: 0 });
};

const unansweredList = (locale: string, ticked = true): PlannedLocale => {
  return planned(locale, {
    check: ticked ? "mixed" : "unchecked",
    pick: { selection: new Set([LIST]), answers: {} },
    unanswered: true,
    scope: { kind: "leaves", addresses: [LIST], answers: {} },
    fields: 1,
  });
};

const planOf = (...locales: PlannedLocale[]): RunPlan => {
  const ticked = locales.filter((each) => each.offered && each.check !== "unchecked");
  return {
    live: false,
    locales,
    ticked,
    fields: ticked.reduce((sum, each) => sum + each.fields, 0),
    upToDate: false,
  };
};

const inputOf = (run: DocumentRunState | null, plan: RunPlan | null = null): BarInput => {
  return { read: { data: { run }, isError: false }, abilities: { translate: true }, plan };
};

const idleInput = (plan: RunPlan | null): BarInput => {
  return inputOf(null, plan);
};

const readyPlan = planOf(whole("es", 4));

describe("before the document is read", () => {
  it("shows loading while there is no data and no error", () => {
    expect(
      barStateOf({
        read: { data: undefined, isError: false },
        abilities: { translate: true },
        plan: null,
      })
    ).toEqual({ kind: "loading" });
  });

  it("shows loading before any idle state", () => {
    expect(
      barStateOf({
        read: { data: undefined, isError: false },
        abilities: { translate: false },
        plan: readyPlan,
      })
    ).toEqual({ kind: "loading" });
  });

  it.each<[string, BarInput["read"]["data"]]>([
    ["no data", undefined],
    ["older data holding a live run", { run: runningRun }],
    ["older data holding a failed run", { run: failedRun }],
    ["older idle data", { run: null }],
  ])("shows unread when the read failed, over %s", (_, data) => {
    expect(
      barStateOf({ read: { data, isError: true }, abilities: { translate: true }, plan: readyPlan })
    ).toEqual({ kind: "unread" });
  });
});

describe("a live run", () => {
  it("is queued with the run's locales in its order and the undelivered ones among them", () => {
    expect(barStateOf(inputOf(queuedRun))).toEqual({
      kind: "queued",
      locales: ["fr", "de", "it"],
      undelivered: ["de", "it"],
      queuedAt: AT,
      may: { run: true, cancel: true },
    });
  });

  it("is translating at the run's current locale, counting the delivered ones before it", () => {
    expect(barStateOf(inputOf(runningRun))).toEqual({
      kind: "translating",
      current: "de",
      position: 2,
      locales: ["fr", "de", "it"],
      undelivered: ["de", "it"],
      queuedAt: AT,
      may: { run: true, cancel: true },
    });
  });

  it.each([
    { run: true, cancel: false },
    { run: false, cancel: true },
  ])("carries what the user may do with it: %o", (may) => {
    expect(barStateOf(inputOf({ ...queuedRun, may }))).toMatchObject({ kind: "queued", may });
  });

  it("shows without the translate right", () => {
    expect(barStateOf({ ...inputOf(queuedRun), abilities: { translate: false } })).toMatchObject({
      kind: "queued",
    });
  });

  it("goes before a ready plan", () => {
    expect(barStateOf(inputOf(queuedRun, { ...readyPlan, live: true }))).toMatchObject({
      kind: "queued",
    });
  });
});

describe("a failed run", () => {
  it.each([
    { run: true, cancel: false },
    { run: false, cancel: true },
  ])("carries when it was queued and what the user may do with it: %o", (may) => {
    expect(barStateOf(inputOf({ ...failedRun, may }))).toMatchObject({
      kind: "failed",
      queuedAt: AT,
      may,
    });
  });

  it("names the run's failed locale and message, and retries what the run did not deliver", () => {
    expect(barStateOf(inputOf(failedRun))).toEqual({
      kind: "failed",
      failedLocale: "de",
      message: "Quota exceeded",
      retry: ["de", "it"],
      queuedAt: AT,
      may: { run: true, cancel: true },
      idle: { kind: "nothing-joinable" },
    });
  });

  it("shows the newest run only, whatever an older run left on the locales' own rows", () => {
    const olderFailure: RunState = {
      status: "failed",
      locales: ["pl"],
      queuedAt: EARLIER,
      message: "Timed out",
    };
    const data = { locales: [state("pl", olderFailure)], run: failedRun };

    const input: BarInput = { ...inputOf(null), read: { data, isError: false } };

    expect(barStateOf(input)).toMatchObject({
      failedLocale: "de",
      message: "Quota exceeded",
      retry: ["de", "it"],
      queuedAt: AT,
      may: { run: true, cancel: true },
    });
  });

  it("names the first to fail as the server saw it, not the first failed locale in read order", () => {
    const itFailedFirst: DocumentRunState = { ...failedRun, failedLocale: "it" };
    const data = {
      locales: [state("de", { ...failedRun, status: "failed" }), state("it", null)],
      run: itFailedFirst,
    };

    const input: BarInput = { ...inputOf(null), read: { data, isError: false } };

    expect(barStateOf(input)).toMatchObject({ kind: "failed", failedLocale: "it" });
  });

  it.each<[string, boolean, RunPlan, IdleBarState]>([
    ["no-right", false, readyPlan, { kind: "no-right" }],
    ["nothing-ticked", true, planOf(whole("es", 4, false)), { kind: "nothing-ticked" }],
    ["unanswered", true, planOf(unansweredList("es")), { kind: "unanswered", locale: "es" }],
    ["ready", true, readyPlan, { kind: "ready", locales: ["es"], fields: 4 }],
  ])("carries the idle state as if it did not exist: %s", (_, translate, plan, idle) => {
    const expected: BarState = {
      kind: "failed",
      failedLocale: "de",
      message: "Quota exceeded",
      retry: ["de", "it"],
      queuedAt: AT,
      may: { run: true, cancel: true },
      idle,
    };
    expect(barStateOf({ ...inputOf(failedRun, plan), abilities: { translate } })).toEqual(expected);
  });
});

describe("an idle bar", () => {
  it.each<[string, RunPlan | null]>([
    ["a ready plan", readyPlan],
    ["no plan", null],
  ])("asks for the translate right first, with %s", (_, plan) => {
    expect(barStateOf({ ...idleInput(plan), abilities: { translate: false } })).toEqual({
      kind: "no-right",
    });
  });

  it.each<[string, RunPlan | null]>([
    ["no plan", null],
    ["a plan of no locales", planOf()],
    ["a plan where no locale is offered", planOf(notOffered("fr"), notOffered("de"))],
    ["a plan of rows of a failed run only", { ...planOf(notOffered("fr")), upToDate: false }],
  ])("has nothing joinable with %s", (_, plan) => {
    expect(barStateOf(idleInput(plan))).toEqual({ kind: "nothing-joinable" });
  });

  it("says every locale is up to date when nothing is ticked and every row is", () => {
    const plan = { ...planOf(whole("de", 4, false), whole("fr", 4, false)), upToDate: true };

    expect(barStateOf(idleInput(plan))).toEqual({ kind: "up-to-date" });
  });

  it("is ready, not up to date, once a locale of an up-to-date document is ticked", () => {
    const plan = { ...planOf(whole("de", 4), whole("fr", 4, false)), upToDate: true };

    expect(barStateOf(idleInput(plan))).toMatchObject({ kind: "ready", locales: ["de"] });
  });

  it("claims nothing is up to date when only a no-staleness behind row is left out", () => {
    expect(barStateOf(idleInput(planOf(notOffered("fr"), whole("de", 4, false))))).toEqual({
      kind: "nothing-ticked",
    });
  });

  it("has nothing ticked when an offered locale is left unticked", () => {
    expect(barStateOf(idleInput(planOf(whole("fr", 5, false), notOffered("de"))))).toEqual({
      kind: "nothing-ticked",
    });
  });

  it("names the first ticked locale in plan order whose list is unanswered", () => {
    const plan = planOf(whole("es", 4), unansweredList("fr"), unansweredList("de"));
    expect(barStateOf(idleInput(plan))).toEqual({ kind: "unanswered", locale: "fr" });
  });

  it("passes over an unanswered list on an unticked locale", () => {
    expect(barStateOf(idleInput(planOf(unansweredList("fr", false), whole("de", 3))))).toEqual({
      kind: "ready",
      locales: ["de"],
      fields: 3,
    });
  });

  it("is ready with the ticked locales in plan order and the plan's field total", () => {
    const plan = planOf(whole("fr", 5), notOffered("es"), whole("de", 3), whole("it", 7, false));
    expect(barStateOf(idleInput(plan))).toEqual({
      kind: "ready",
      locales: ["fr", "de"],
      fields: 8,
    });
  });

  it("stays idle when the document has no run that needs attention", () => {
    expect(barStateOf(inputOf(null, readyPlan))).toEqual({
      kind: "ready",
      locales: ["es"],
      fields: 4,
    });
  });
});
