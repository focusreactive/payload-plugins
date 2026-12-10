// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { BarState } from "../../../../entities/translation/index.js";
import { LiveControls } from "../LiveControls.js";
import { AT, commandsDouble, labelOf, underConfig } from "./runBar.fixture.js";

afterEach(cleanup);

type Live = Extract<BarState, { kind: "queued" | "translating" }>;

type May = Live["may"];

const live = (kind: Live["kind"], may: May): Live => {
  const run = { locales: ["de"], undelivered: ["de"], queuedAt: AT, may };
  if (kind === "queued") return { kind, ...run };
  return { kind, ...run, current: "de", position: 1 };
};

const drawn = (state: Live) => {
  render(
    underConfig(
      <LiveControls
        state={state}
        commands={commandsDouble()}
        labelOf={labelOf}
        now={new Date(AT)}
      />
    )
  );
  return {
    runNow: screen.queryByRole("button", { name: /run .* now/iu }),
    cancel: screen.queryByRole("button", { name: /cancel/iu }),
  };
};

const BOTH: May = { run: true, cancel: true };
const NEITHER: May = { run: false, cancel: false };

describe("the controls of a live run", () => {
  it("draws Run now and Cancel on a queued run the user may run and cancel", () => {
    const { runNow, cancel } = drawn(live("queued", BOTH));

    expect(runNow).not.toBeNull();
    expect(cancel).not.toBeNull();
  });

  it("draws neither on a queued run the user may neither run nor cancel", () => {
    const { runNow, cancel } = drawn(live("queued", NEITHER));

    expect(runNow).toBeNull();
    expect(cancel).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("DE");
  });

  it("draws Cancel alone on a queued run the user may cancel but not run", () => {
    const { runNow, cancel } = drawn(live("queued", { run: false, cancel: true }));

    expect(runNow).toBeNull();
    expect(cancel).not.toBeNull();
  });

  it("draws Run now alone on a queued run the user may run but not cancel", () => {
    const { runNow, cancel } = drawn(live("queued", { run: true, cancel: false }));

    expect(runNow).not.toBeNull();
    expect(cancel).toBeNull();
  });

  it("draws Cancel, and never Run now, on a translating run the user may run and cancel", () => {
    const { runNow, cancel } = drawn(live("translating", BOTH));

    expect(runNow).toBeNull();
    expect(cancel).not.toBeNull();
  });

  it("draws no Cancel on a translating run the user may not cancel, though they may run it", () => {
    expect(drawn(live("translating", { run: true, cancel: false })).cancel).toBeNull();
  });
});
