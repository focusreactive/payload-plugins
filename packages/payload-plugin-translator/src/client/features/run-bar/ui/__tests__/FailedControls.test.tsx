// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { BarState, RunPlan } from "../../../../entities/translation/index.js";
import { FailedControls } from "../FailedControls.js";
import { AT, commandsDouble, labelOf, underConfig } from "./runBar.fixture.js";

afterEach(cleanup);

type Failed = Extract<BarState, { kind: "failed" }>;

const failed = (may: Failed["may"]): Failed => {
  return {
    kind: "failed",
    failedLocale: "de",
    message: "Quota exceeded",
    retry: ["de"],
    queuedAt: AT,
    may,
    idle: { kind: "ready", locales: ["fr"], fields: 3 },
  };
};

const plan: RunPlan = { live: false, locales: [], ticked: [], fields: 3, upToDate: false };

const drawn = (state: Failed) => {
  render(
    underConfig(
      <FailedControls
        state={state}
        plan={plan}
        commands={commandsDouble()}
        labelOf={labelOf}
        rebuild={{ label: "Rebuild", reason: null, onSelect: () => undefined }}
        untranslated={["DE"]}
      />
    )
  );
  return {
    retry: screen.queryByRole("button", { name: /retry/iu }),
    start: screen.queryAllByRole("button", { name: /translate|start/iu }),
  };
};

describe("the controls of a failed run", () => {
  it.each([true, false])(
    "draws Retry on a run the user may run, whatever cancel says: %s",
    (cancel) => {
      expect(drawn(failed({ run: true, cancel })).retry).not.toBeNull();
    }
  );

  it.each([true, false])(
    "draws no Retry on a run the user may not run, and still draws Start (cancel %s)",
    (cancel) => {
      const { retry, start } = drawn(failed({ run: false, cancel }));

      expect(retry).toBeNull();
      expect(start.length).toBeGreaterThan(0);
      expect(screen.getByRole("alert").textContent).toContain("DE");
    }
  );
});
