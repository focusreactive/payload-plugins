import { describe, expect, it, vi } from "vitest";

import { putBackOnTheQueue } from "../putBackOnTheQueue.js";
import { inMemoryRunRecordStore } from "../../../modules/runs/__tests__/fixtures/inMemoryRunRecordStore.js";
import { runRow } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import type { RunRecordStore } from "../../../modules/runs/index.js";
import type { AuthorisedHandle } from "../../../shared/access/authorised.js";
import type { RequestScope } from "../../../shared/payload/RequestScope.shapes.js";
import { aRequestWithATransaction } from "./fixtures/aRequestWithATransaction.js";
import { aRetryingRunner } from "./fixtures/aRetryingRunner.js";

const failedRow = (handle: string, over: Parameters<typeof runRow>[0] = {}) => {
  return runRow({
    handle,
    collectionId: `doc-${handle}`,
    outcome: "failed",
    startedAt: "2026-10-27T10:00:01.000Z",
    settledAt: "2026-10-27T10:01:00.000Z",
    attempts: 1,
    ...over,
  });
};

const as = (...handles: string[]) => handles as AuthorisedHandle[];

function aWorld(
  options: { transactions?: boolean; script?: Parameters<typeof aRetryingRunner>[0] } = {}
) {
  const log: string[] = [];
  const { req } = aRequestWithATransaction({ transactions: options.transactions, log });
  const store = inMemoryRunRecordStore({ log });
  store.rows.push(failedRow("a"), failedRow("b"), failedRow("c"));
  const scopes: (RequestScope | undefined)[] = [];
  const factory = vi.fn((_payload: unknown, scope?: RequestScope): RunRecordStore => {
    scopes.push(scope);
    return store;
  });
  const retrying = aRetryingRunner({ ...options.script, log });
  const put = (handles: AuthorisedHandle[]) => {
    return putBackOnTheQueue({
      req,
      runner: retrying.runner,
      runRecordStoreFactory: factory,
      handles,
    });
  };
  const outcomeOf = (handle: string) => store.rows.find((row) => row.handle === handle)?.outcome;
  return { req, log, store, factory, scopes, put, outcomeOf, ...retrying };
}

describe("putBackOnTheQueue", () => {
  describe("with a transaction", () => {
    it("opens it once, writes the job and then the record, and commits once", async () => {
      const { put, log } = aWorld();

      await put(as("a", "b"));

      expect(log).toEqual(["init", "retry", "recordRequeued", "commit"]);
    });

    it("gives the runner and the record store the scope carrying its id", async () => {
      const { put, scopes, retry } = aWorld();

      await put(as("a"));

      expect(retry.mock.calls[0]?.[1]).toEqual({ transactionID: 7 });
      expect(scopes).toEqual([{ transactionID: 7 }]);
    });

    it("queues the rows of the handles answered success, and leaves the others", async () => {
      const { put, outcomeOf } = aWorld({
        script: { script: { b: { success: false, error: "not_found" } } },
      });

      const results = await put(as("a", "b", "c"));

      expect(results).toEqual([
        { success: true },
        { success: false, error: "not_found" },
        { success: true },
      ]);
      expect([outcomeOf("a"), outcomeOf("b"), outcomeOf("c")]).toEqual([null, "failed", null]);
    });

    it("kills the transaction and commits nothing when the runner throws", async () => {
      const boom = new Error("jobs down");
      const { put, log, outcomeOf } = aWorld({ script: { throws: boom } });

      await expect(put(as("a"))).rejects.toBe(boom);

      expect(log).toEqual(["init", "retry", "kill"]);
      expect(outcomeOf("a")).toBe("failed");
    });

    it("kills the transaction and commits nothing when the record write throws", async () => {
      const { put, log, store } = aWorld();
      const boom = new Error("record down");
      vi.spyOn(store, "recordRequeued").mockRejectedValue(boom);

      await expect(put(as("a"))).rejects.toBe(boom);

      expect(log).toEqual(["init", "retry", "kill"]);
    });

    it("kills the transaction and answers nothing put back when a handle could not be retried", async () => {
      const { put, log, outcomeOf } = aWorld({
        script: { script: { b: { success: false, error: "could_not_retry" } } },
      });

      const results = await put(as("a", "b"));

      expect(results).toEqual([
        { success: false, error: "could_not_retry" },
        { success: false, error: "could_not_retry" },
      ]);
      expect(log).toEqual(["init", "retry", "kill"]);
      expect(outcomeOf("a")).toBe("failed");
    });
  });

  describe("without a transaction", () => {
    it("writes the record before it calls the runner", async () => {
      const { put, log } = aWorld({ transactions: false });

      await put(as("a"));

      expect(log).toEqual(["recordRequeued", "retry"]);
    });

    it("gives the runner and the record store no scope", async () => {
      const { put, scopes, retry } = aWorld({ transactions: false });

      await put(as("a"));

      expect(retry.mock.calls[0]?.[1]).toBeUndefined();
      expect(scopes[0]?.transactionID).toBeUndefined();
    });

    it("leaves the rows queued for a handle the runner did not put back, and answers as it did", async () => {
      const { put, outcomeOf } = aWorld({
        transactions: false,
        script: { script: { b: { success: false, error: "not_found" } } },
      });

      const results = await put(as("a", "b"));

      expect(results[1]).toEqual({ success: false, error: "not_found" });
      expect(outcomeOf("b")).toBeNull();
    });
  });

  it("runs nothing: neither a run nor an enqueue", async () => {
    const { put, runner } = aWorld();

    await put(as("a"));

    expect(runner.run).not.toHaveBeenCalled();
    expect(runner.enqueue).not.toHaveBeenCalled();
  });
});
