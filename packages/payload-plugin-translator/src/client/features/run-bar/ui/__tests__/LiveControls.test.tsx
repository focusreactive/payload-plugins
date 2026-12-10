// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { BarState } from "../../../../entities/translation/index.js";
import { LiveControls } from "../LiveControls.js";
import { AT, commandsDouble, labelOf, underConfig } from "./runBar.fixture.js";

afterEach(cleanup);

type Live = Extract<BarState, { kind: "queued" | "translating" }>;

const live = (kind: Live["kind"], mayAct: boolean): Live => {
  const run = { locales: ["de"], undelivered: ["de"], queuedAt: AT, mayAct };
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

describe("the controls of a live run", () => {
  it("draws Run now and Cancel on a queued run the user may act on", () => {
    const { runNow, cancel } = drawn(live("queued", true));

    expect(runNow).not.toBeNull();
    expect(cancel).not.toBeNull();
  });

  it("draws neither on a queued run the user may not act on", () => {
    const { runNow, cancel } = drawn(live("queued", false));

    expect(runNow).toBeNull();
    expect(cancel).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("DE");
  });

  it("draws Cancel, and never Run now, on a translating run the user may act on", () => {
    const { runNow, cancel } = drawn(live("translating", true));

    expect(runNow).toBeNull();
    expect(cancel).not.toBeNull();
  });

  it("draws no Cancel on a translating run the user may not act on", () => {
    expect(drawn(live("translating", false)).cancel).toBeNull();
  });
});
