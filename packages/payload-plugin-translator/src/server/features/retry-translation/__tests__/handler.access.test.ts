import { beforeEach, describe, expect, it, vi } from "vitest";

import { storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import type { RunRecord } from "../../../modules/runs/index.js";
import { aRetryingRunner } from "../../_lib/__tests__/fixtures/aRetryingRunner.js";

vi.mock("../../../shared/access/refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

const { RetryTranslationHandler } = await import("../handler.js");
const { refusedTargets } = await import("../../../shared/access/refusedTargets.js");
const { AVAILABLE, aRunnerFactory, documentRequest, failedRun } = await import("./fixtures.js");

const ASKS = { collection_slug: "posts", collection_id: "d1" };

describe("POST /retry asks about the run it was given", () => {
  let retrying: ReturnType<typeof aRetryingRunner>;
  let handler: InstanceType<typeof RetryTranslationHandler>;

  const answering = (rows: RunRecord[], manageJobs = true) => {
    retrying = aRetryingRunner();
    const runs = storeDouble({ findByDocument: vi.fn().mockResolvedValue(rows) });
    handler = new RetryTranslationHandler(
      { ...AVAILABLE, mayManageJobs: async () => manageJobs },
      aRunnerFactory(retrying.runner),
      () => runs
    );
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (refusedTargets as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(new Set<string>());
  });

  it("refuses a run someone else queued when the operator's right is refused", async () => {
    answering([failedRun({ requesterId: "bob" })], false);

    const response = await handler.handle(documentRequest(ASKS));

    expect(response.status).toBe(403);
    expect(retrying.retry).not.toHaveBeenCalled();
  });

  it("retries a run someone else queued when the operator's right is granted", async () => {
    answering([failedRun({ requesterId: "bob" })], true);

    await handler.handle(documentRequest(ASKS));

    expect(retrying.retry).toHaveBeenCalled();
  });

  it("refuses when the caller may not change the run's document", async () => {
    answering([failedRun()]);
    (refusedTargets as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(new Set(["d1"]));

    const response = await handler.handle(documentRequest(ASKS));

    expect(response.status).toBe(403);
    expect(retrying.retry).not.toHaveBeenCalled();
  });

  it("refuses a run nobody is recorded as having started, whatever the caller holds", async () => {
    answering([failedRun({ requesterId: null, requesterCollection: null })]);

    const response = await handler.handle(documentRequest(ASKS));

    expect(response.status).toBe(403);
    expect(retrying.retry).not.toHaveBeenCalled();
  });

  it("retries the run for a caller the rule allows", async () => {
    answering([failedRun()]);

    const response = await handler.handle(documentRequest(ASKS));

    expect(retrying.retry.mock.calls[0]?.[0]).toEqual(["run-1"]);
    expect(response.status).toBe(204);
  });
});
