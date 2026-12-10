// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { BarState, RunPlan } from "../../../../entities/translation/index.js";
import { RunBar } from "../RunBar.js";
import { AT, commandsDouble, labelOf, underConfig } from "./runBar.fixture.js";

afterEach(cleanup);

const REFUSAL = "The server did not run this translation: your rights changed.";

const live = (kind: "queued" | "translating", mayAct: boolean): BarState => {
  const run = { locales: ["de"], undelivered: ["de"], queuedAt: AT, mayAct };
  if (kind === "queued") return { kind, ...run };
  return { kind, ...run, current: "de", position: 1 };
};
const failed = (mayAct: boolean): BarState => {
  return {
    kind: "failed",
    failedLocale: "de",
    message: "no",
    retry: ["de"],
    queuedAt: AT,
    mayAct,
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

describe("the bar draws Run now, Retry and Cancel only where the user may act", () => {
  it.each<[string, BarState, ("runNow" | "cancel" | "retry")[]]>([
    ["queued", live("queued", true), ["runNow", "cancel"]],
    ["translating", live("translating", true), ["cancel"]],
    ["failed", failed(true), ["retry"]],
  ])("draws the controls of a %s run the user may act on", (_name, state, drawn) => {
    draw({ state });

    const found = buttons();
    for (const name of drawn) expect(found[name], name).not.toBeNull();
  });

  it.each<[string, BarState]>([
    ["queued", live("queued", false)],
    ["translating", live("translating", false)],
    ["failed", failed(false)],
  ])("draws none of them on a %s run the user may not act on", (_name, state) => {
    draw({ state });

    expect(buttons()).toStrictEqual({ runNow: null, cancel: null, retry: null });
  });
});

describe("a refusal is its own line", () => {
  it("comes first, as an alert, above the state's line", () => {
    draw({ state: live("queued", true), error: REFUSAL });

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
    const { redraw } = draw({ state: live("queued", true) });
    screen.getByRole("button", { name: /cancel/iu }).focus();

    redraw({ state: live("queued", false), error: REFUSAL });

    expect(document.activeElement).toBe(screen.getByRole("alert"));
  });
});
