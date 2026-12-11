import { beforeAll, describe, expect, it } from "vitest";

import { outcomesOf, reportedChecks, type Reported } from "./fixtures/reportedChecks.js";

const CONFIG = "src/testing/__tests__/fixtures/runnerClaims.vitest.config.ts";

const IMPLEMENTS_WHAT_IT_DECLARES =
  "a runner does what its provider says it does implements every capability the provider declares, and nothing it denies";

describe("assertTaskRunnerContract, run against runners whose provider claims what they lack", () => {
  let checks: Reported[] = [];

  beforeAll(async () => {
    checks = await reportedChecks(CONFIG);
  }, 120_000);

  it("passes the check for a runner that declares exactly what it implements", () => {
    expect(outcomesOf(checks, "an honest runner")[IMPLEMENTS_WHAT_IT_DECLARES]).toBe("passed");
  });

  it("fails the check for a provider declaring stop over a runner with no stop", () => {
    const outcomes = outcomesOf(checks, "a runner that declares stop it does not implement");

    expect(outcomes[IMPLEMENTS_WHAT_IT_DECLARES]).toBe("failed");
  });

  it("fails the check for a provider declaring run over a runner with no run", () => {
    const outcomes = outcomesOf(checks, "a runner that declares run it does not implement");

    expect(outcomes[IMPLEMENTS_WHAT_IT_DECLARES]).toBe("failed");
  });
});
