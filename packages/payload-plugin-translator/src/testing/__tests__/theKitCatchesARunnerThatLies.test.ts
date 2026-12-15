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

  describe("for retry", () => {
    const RETRYING = "retrying is answered, not refused";
    const COUNT = `${RETRYING} retry answers one result for each handle it is given answers as many results as handles, a repeated handle included`;
    const EXECUTES = `${RETRYING} retry puts a run back without executing it reports no terminal event for a queued run it is asked to retry`;
    const AGAIN = `${RETRYING} retry puts a run back without executing it answers success again for a run that is already open, and reports no event`;
    const NOT_FOUND = `${RETRYING} retry answers one result for each handle it is given answers a handle that no longer names anything with not_found`;
    const ORDER = `${RETRYING} retry answers one result for each handle it is given answers in the order of the handles given`;

    it("passes every retry check for an honest runner", () => {
      const outcomes = outcomesOf(checks, "an honest retrying runner");

      expect(outcomes[IMPLEMENTS_WHAT_IT_DECLARES]).toBe("passed");
      for (const title of [COUNT, EXECUTES, AGAIN, NOT_FOUND, ORDER]) {
        expect(outcomes[title], title).toBe("passed");
      }
    });

    it("fails a provider declaring retry over a runner with none", () => {
      const outcomes = outcomesOf(checks, "a runner that declares retry it does not implement");

      expect(outcomes[IMPLEMENTS_WHAT_IT_DECLARES]).toBe("failed");
    });

    it("fails a runner that implements retry and declares nothing", () => {
      const outcomes = outcomesOf(checks, "a runner that implements retry and declares nothing");

      expect(outcomes[IMPLEMENTS_WHAT_IT_DECLARES]).toBe("failed");
    });

    it("fails a runner that answers the wrong number of results", () => {
      expect(outcomesOf(checks, "a runner that answers the wrong number of results")[COUNT]).toBe(
        "failed"
      );
    });

    it("fails a runner that executes while it retries", () => {
      expect(outcomesOf(checks, "a runner that executes while it retries")[EXECUTES]).toBe(
        "failed"
      );
    });

    it("fails a runner that answers in reverse order", () => {
      expect(outcomesOf(checks, "a runner that answers in reverse order")[ORDER]).toBe("failed");
    });

    it("fails a runner that answers success for a spent handle", () => {
      expect(
        outcomesOf(checks, "a runner that answers success for a spent handle")[NOT_FOUND]
      ).toBe("failed");
    });
  });
});
