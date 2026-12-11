// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { BarState, RunPlan } from "../../../../entities/translation/index.js";
import { RunBar } from "../RunBar.js";
import { AT, commandsDouble, labelOf, underConfig } from "./runBar.fixture.js";

afterEach(cleanup);

const REFUSAL = "The server did not run this translation: your rights changed.";

type May = { run: boolean; cancel: boolean };
const BOTH: May = { run: true, cancel: true };
const NEITHER: May = { run: false, cancel: false };

const live = (kind: "queued" | "translating", may: May): BarState => {
  const run = { locales: ["de"], undelivered: ["de"], queuedAt: AT, may };
  if (kind === "queued") return { kind, ...run };
  return { kind, ...run, current: "de", position: 1 };
};
const failed = (may: May): BarState => {
  return {
    kind: "failed",
    failedLocale: "de",
    message: "no",
    retry: ["de"],
    queuedAt: AT,
    may,
    idle: { kind: "nothing-ticked" },
  };
};

const PLAN: RunPlan = { live: false, locales: [], ticked: [], fields: 0, upToDate: false };

type Drawn = { state: BarState; plan?: RunPlan | null; error?: string | null };

const barOf = ({ state, plan = PLAN, error = null }: Drawn) => {
  return (
    <RunBar
      state={state}
      plan={plan}
      commands={commandsDouble({ error: error === null ? null : new Error(error) })}
      labelOf={labelOf}
      original="EN"
      now={new Date(AT)}
    />
  );
};

const draw = (drawn: Drawn) => {
  const view = render(underConfig(barOf(drawn)));
  return {
    ...view,
    redraw: (next: Drawn) => view.rerender(underConfig(barOf(next))),
  };
};

const buttons = () => ({
  runNow: screen.queryByRole("button", { name: /run .* now/iu }),
  cancel: screen.queryByRole("button", { name: /cancel/iu }),
  retry: screen.queryByRole("button", { name: /retry/iu }),
});

describe("the bar draws Run now and Retry where the user may run, Cancel where they may cancel", () => {
  it.each<[string, BarState, ("runNow" | "cancel" | "retry")[]]>([
    ["queued", live("queued", BOTH), ["runNow", "cancel"]],
    ["translating", live("translating", BOTH), ["cancel"]],
    ["failed", failed(BOTH), ["retry"]],
  ])("draws the controls of a %s run the user may run and cancel", (_name, state, drawn) => {
    draw({ state });

    const found = buttons();
    for (const name of drawn) expect(found[name], name).not.toBeNull();
  });

  it.each<[string, BarState]>([
    ["queued", live("queued", NEITHER)],
    ["translating", live("translating", NEITHER)],
    ["failed", failed(NEITHER)],
  ])("draws none of them on a %s run the user may neither run nor cancel", (_name, state) => {
    draw({ state });

    expect(buttons()).toStrictEqual({ runNow: null, cancel: null, retry: null });
  });

  it.each<[string, BarState, { runNow: boolean; cancel: boolean; retry: boolean }]>([
    [
      "queued, cancel only",
      live("queued", { run: false, cancel: true }),
      { runNow: false, cancel: true, retry: false },
    ],
    [
      "queued, run only",
      live("queued", { run: true, cancel: false }),
      { runNow: true, cancel: false, retry: false },
    ],
    [
      "translating, cancel only",
      live("translating", { run: false, cancel: true }),
      { runNow: false, cancel: true, retry: false },
    ],
    [
      "failed, run only",
      failed({ run: true, cancel: false }),
      { runNow: false, cancel: false, retry: true },
    ],
    [
      "failed, cancel only",
      failed({ run: false, cancel: true }),
      { runNow: false, cancel: false, retry: false },
    ],
  ])("reads each key on its own: %s", (_name, state, expected) => {
    draw({ state });

    const found = buttons();
    expect({
      runNow: found.runNow !== null,
      cancel: found.cancel !== null,
      retry: found.retry !== null,
    }).toStrictEqual(expected);
  });
});

describe("a refusal is its own line", () => {
  it("comes first, as an alert, above the state's line", () => {
    draw({ state: live("queued", BOTH), error: REFUSAL });

    const [refusal, status] = [screen.getByRole("alert"), screen.getByRole("status")];
    expect(refusal.textContent).toBe(REFUSAL);
    expect(refusal.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each<[string, BarState, RunPlan | null]>([
    ["unread", { kind: "unread" }, PLAN],
    ["no-right", { kind: "no-right" }, PLAN],
    ["idle without a plan", { kind: "nothing-ticked" }, null],
    ["nothing-joinable", { kind: "nothing-joinable" }, PLAN],
  ])("is drawn alone on a bar that is %s", (_name, state, plan) => {
    draw({ state, plan, error: REFUSAL });

    const bar = within(screen.getByRole("region", { name: "Translation run" }));
    expect(bar.getByRole("alert").textContent).toBe(REFUSAL);
    expect(bar.queryByRole("status")).toBeNull();
    expect(bar.queryAllByRole("button")).toHaveLength(0);
  });

  it("draws nothing for a hidden bar with no refusal", () => {
    draw({ state: { kind: "unread" } });

    expect(screen.queryByRole("region", { name: "Translation run" })).toBeNull();
  });

  it("takes focus from the pressed button when that button goes", () => {
    const { redraw } = draw({ state: live("queued", BOTH) });
    screen.getByRole("button", { name: /cancel/iu }).focus();

    redraw({ state: live("queued", NEITHER), error: REFUSAL });

    expect(document.activeElement).toBe(screen.getByRole("alert"));
  });
});
