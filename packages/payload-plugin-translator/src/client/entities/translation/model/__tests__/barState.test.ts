import { describe, expect, it } from "vitest";

import type { DocumentRunState } from "../../../../../types/wire/DocumentRunState.js";
import type { LocaleState } from "../../../../../types/wire/DocumentTranslationState.js";
import type { RunState } from "../../../../../types/wire/RunState.js";
import type { BarInput, BarState, IdleBarState } from "../BarState.types.js";
import { barStateOf } from "../barState.js";
import type { PlannedLocale, RunPlan } from "../RunPlan.types.js";
import type { RunOffer } from "../RunOffer.types.js";

const AT = "2026-11-01T09:00:00.000Z";
const EARLIER = "2026-10-30T09:00:00.000Z";
const LIST = "blocks";
const RUN = ["fr", "de", "it"];

const queuedRun: DocumentRunState = {
  status: "queued",
  locales: RUN,
  queuedAt: AT,
  undelivered: ["de", "it"],
};
const runningRun: DocumentRunState = {
  status: "running",
  locales: RUN,
  queuedAt: AT,
  undelivered: ["de", "it"],
  current: "de",
};
const failedRun: DocumentRunState = {
  status: "failed",
  locales: RUN,
  queuedAt: AT,
  undelivered: ["de", "it"],
  failedLocale: "de",
  message: "Quota exceeded",
};

const state = (locale: string, run: RunState | null): LocaleState => {
  return { locale, content: { kind: "empty" }, run, rows: { unlinkedLists: [], missingRows: [] } };
};

const offeredWith = (ticked: boolean): RunOffer => {
  return { kind: "offered", defaultTicked: ticked, defaultScope: "whole" };
};

const whole = (locale: string, fields: number, ticked = true): PlannedLocale => {
  return {
    locale,
    offer: offeredWith(ticked),
    ticked,
    pick: null,
    edited: false,
    unanswered: false,
    scope: { kind: "whole" },
    fields,
    total: fields,
  };
};

const notOffered = (locale: string): PlannedLocale => {
  return {
    locale,
    offer: { kind: "none" },
    ticked: false,
    pick: null,
    edited: false,
    unanswered: false,
    scope: { kind: "whole" },
    fields: 0,
    total: 4,
  };
};

const emptyPick = (locale: string, ticked = true): PlannedLocale => {
  return {
    locale,
    offer: offeredWith(ticked),
    ticked,
    pick: { selection: new Set<string>(), answers: {} },
    edited: true,
    unanswered: false,
    scope: { kind: "leaves", addresses: [], answers: {} },
    fields: 0,
    total: 4,
  };
};

const unansweredList = (locale: string, ticked = true): PlannedLocale => {
  return {
    locale,
    offer: offeredWith(ticked),
    ticked,
    pick: { selection: new Set([LIST]), answers: {} },
    edited: true,
    unanswered: true,
    scope: { kind: "leaves", addresses: [LIST], answers: {} },
    fields: 1,
    total: 4,
  };
};

const planOf = (...locales: PlannedLocale[]): RunPlan => {
  const ticked = locales.filter((planned) => planned.ticked);
  return {
    live: false,
    locales,
    ticked,
    fields: ticked.reduce((sum, planned) => sum + planned.fields, 0),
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
    });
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
  it("names the run's failed locale and message, and retries what the run did not deliver", () => {
    expect(barStateOf(inputOf(failedRun))).toEqual({
      kind: "failed",
      failedLocale: "de",
      message: "Quota exceeded",
      retry: ["de", "it"],
      idle: { kind: "nothing-tickable" },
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
  ])("has nothing tickable with %s", (_, plan) => {
    expect(barStateOf(idleInput(plan))).toEqual({ kind: "nothing-tickable" });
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

  it("names an unanswered list before an earlier empty pick", () => {
    const plan = planOf(emptyPick("fr"), unansweredList("de"));
    expect(barStateOf(idleInput(plan))).toEqual({ kind: "unanswered", locale: "de" });
  });

  it("names the first ticked locale in plan order whose edited pick is empty", () => {
    const plan = planOf(whole("es", 4), emptyPick("fr"), emptyPick("de"));
    expect(barStateOf(idleInput(plan))).toEqual({ kind: "empty-pick", locale: "fr" });
  });

  it.each<[string, PlannedLocale]>([
    ["an unanswered list", unansweredList("fr", false)],
    ["an empty pick", emptyPick("fr", false)],
  ])("passes over %s on an unticked locale", (_, unticked) => {
    expect(barStateOf(idleInput(planOf(unticked, whole("de", 3))))).toEqual({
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
