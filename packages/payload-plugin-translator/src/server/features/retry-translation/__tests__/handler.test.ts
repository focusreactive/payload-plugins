import { beforeEach, describe, expect, it, vi } from "vitest";
import { storedKeyOf } from "../../../../core/domain/document-address/index.js";
import {
  runRow,
  type RunRecordStoreDouble,
} from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import type { RunResult } from "../../../modules/task-runner/types.js";
import { aRetryingRunner } from "../../_lib/__tests__/fixtures/aRetryingRunner.js";

vi.mock("../../../shared/access/refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

const { RetryTranslationHandler } = await import("../handler.js");
const { AVAILABLE, aRunnerFactory, documentRequest, failedRun, storeDouble } =
  await import("./fixtures.js");

const LOST_JOB = "This run has lost its job — cancel it, then start the translation again.";
const NO_RETRY = "This run can no longer be retried — start the translation again.";

const ASKS = { collection_slug: "posts", collection_id: "d1" };

describe("RetryTranslationHandler", () => {
  let runs: RunRecordStoreDouble;
  let retrying: ReturnType<typeof aRetryingRunner>;
  let handler: InstanceType<typeof RetryTranslationHandler>;

  const answering = (result?: RunResult, rows = [failedRun()]) => {
    runs = storeDouble({ findByDocument: vi.fn().mockResolvedValue(rows) });
    retrying = aRetryingRunner({ script: result ? { "run-1": result } : {} });
    handler = new RetryTranslationHandler(AVAILABLE, aRunnerFactory(retrying.runner), () => runs);
  };

  beforeEach(() => {
    answering();
  });

  describe("what the address must name", () => {
    it("refuses a request naming no document", async () => {
      expect((await handler.handle(documentRequest({ collection_slug: "posts" }))).status).toBe(
        400
      );
    });

    it("refuses a collection the plugin does not translate", async () => {
      const response = await handler.handle(
        documentRequest({ collection_slug: "invoices", collection_id: "d1" })
      );

      expect(response.status).toBe(400);
      expect(retrying.retry).not.toHaveBeenCalled();
    });

    it("answers 404 for a document with no run", async () => {
      answering(undefined, []);

      const response = await handler.handle(documentRequest(ASKS));

      expect(response.status).toBe(404);
      expect(retrying.retry).not.toHaveBeenCalled();
    });
  });

  it("puts the newest run of the document back and answers 204", async () => {
    const older = failedRun({ handle: "older", queuedAt: "2026-10-26T10:00:00.000Z" });
    const newer = failedRun({ handle: "newer", queuedAt: "2026-10-27T10:00:00.000Z" });
    answering(undefined, [older, newer]);

    const response = await handler.handle(documentRequest(ASKS));

    expect(response.status).toBe(204);
    expect(runs.findByDocument).toHaveBeenCalledWith(
      storedKeyOf({ kind: "collection", collection: "posts", id: "d1" })
    );
    expect(retrying.retry.mock.calls[0]?.[0]).toEqual(["newer"]);
    expect(runs.recordRequeued).toHaveBeenCalledWith(["newer"]);
  });

  it("answers 429 when the run is already running", async () => {
    answering({ success: false, error: "already_running" });

    const response = await handler.handle(documentRequest(ASKS));

    expect(response.status).toBe(429);
    expect((await response.json()).message).toBe("Translation task is already in progress");
  });

  it("answers an error when the run could not be put back", async () => {
    answering({ success: false, error: "could_not_retry" });

    expect((await handler.handle(documentRequest(ASKS))).status).toBe(500);
  });

  it("answers 501 for a runner that cannot retry", async () => {
    const withoutRetry = { enqueue: vi.fn(), run: vi.fn() };
    handler = new RetryTranslationHandler(
      AVAILABLE,
      aRunnerFactory(withoutRetry as never),
      () => runs
    );

    expect((await handler.handle(documentRequest(ASKS))).status).toBe(501);
  });

  describe("when the runner finds no job for the run", () => {
    const settled = { settledAt: "2026-10-27T10:02:00.000Z" };

    it.each(["not_found", "already_completed"] as const)(
      "%s: a run left queued is a lost job",
      async (error) => {
        answering({ success: false, error }, [failedRun()]);
        runs.findByDocument
          .mockResolvedValueOnce([failedRun()])
          .mockResolvedValueOnce([runRow({ handle: "run-1", collectionId: "d1" })]);

        const response = await handler.handle(documentRequest(ASKS));

        expect(response.status).toBe(409);
        expect((await response.json()).message).toBe(LOST_JOB);
      }
    );

    it("a run that stays failed can no longer be retried", async () => {
      answering({ success: false, error: "not_found" });

      const response = await handler.handle(documentRequest(ASKS));

      expect(response.status).toBe(409);
      expect((await response.json()).message).toBe(NO_RETRY);
    });

    it("a run that has since started is answered as moved on", async () => {
      answering({ success: false, error: "not_found" });
      runs.findByDocument
        .mockResolvedValueOnce([failedRun()])
        .mockResolvedValueOnce([
          runRow({ handle: "run-1", collectionId: "d1", startedAt: settled.settledAt }),
        ]);

      expect((await handler.handle(documentRequest(ASKS))).status).toBe(204);
    });
  });

  describe("on a global", () => {
    it("puts the global's newest run back and answers 204", async () => {
      answering(undefined, [
        failedRun({ collectionSlug: "header" as never, collectionId: "header" }),
      ]);

      const response = await handler.handleGlobal(documentRequest({ global_slug: "header" }));

      expect(response.status).toBe(204);
      expect(retrying.retry.mock.calls[0]?.[0]).toEqual(["run-1"]);
    });

    it("refuses a global the plugin does not translate", async () => {
      const response = await handler.handleGlobal(documentRequest({ global_slug: "nope" }));

      expect(response.status).toBe(404);
      expect(retrying.retry).not.toHaveBeenCalled();
    });
  });

  it("nothing executes: no run, no enqueue", async () => {
    await handler.handle(documentRequest(ASKS));

    expect(retrying.runner.run).not.toHaveBeenCalled();
    expect(retrying.runner.enqueue).not.toHaveBeenCalled();
  });
});
