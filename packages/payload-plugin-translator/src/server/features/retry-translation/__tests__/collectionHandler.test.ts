import type { PayloadRequest } from "payload";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { inMemoryRunRecordStore } from "../../../modules/runs/__tests__/fixtures/inMemoryRunRecordStore.js";
import {
  at,
  everyoneMayReadAndStart,
  failure,
  world,
} from "../../_lib/__tests__/fixtures.retryPlan.js";
import { aRequestWithATransaction } from "../../_lib/__tests__/fixtures/aRequestWithATransaction.js";
import { aRetryingRunner } from "../../_lib/__tests__/fixtures/aRetryingRunner.js";
import type { RunResult } from "../../../modules/task-runner/types.js";
import { AVAILABLE, aRunnerFactory } from "./fixtures.js";

vi.mock("../../../shared/payload/collections.js", () => ({
  visibleIds: (...args: unknown[]) => world.visible(...args),
}));
vi.mock("../../../shared/access/authorisedToStart.js", () => ({
  authorisedToStart: (...args: unknown[]) => world.access(...args),
}));

const { RetryCollectionHandler } = await import("../collectionHandler.js");

const HOURS = 3_600_000;

beforeEach(() => {
  world.readable = null;
  world.manages = false;
  everyoneMayReadAndStart();
});

function aWorld(documents: number, script: Record<string, RunResult> = {}, limit = 3) {
  const store = inMemoryRunRecordStore();
  const settledJustNow = new Date(Date.now() - HOURS).toISOString();
  for (let n = 0; n < documents; n += 1) {
    store.rows.push(failure(`d${n}`, { settledAt: settledJustNow, queuedAt: at(n) }));
  }
  const retrying = aRetryingRunner({ script });
  const handler = new RetryCollectionHandler(
    { ...AVAILABLE, maxDocumentsPerRequest: limit, mayManageJobs: async () => world.manages },
    aRunnerFactory(retrying.runner),
    () => store
  );
  const { req } = aRequestWithATransaction({ transactions: false });
  const json = vi.fn(async () => ({
    collection_id: ["ghost"],
    handle: ["run-ghost"],
    select_all: true,
  }));
  const request = (params: Record<string, string> = { collection_slug: "posts" }) => {
    return Object.assign(req, { routeParams: params, json }) as PayloadRequest;
  };
  const answer = async (params?: Record<string, string>) => {
    const response = await handler.handle(request(params));
    return { status: response.status, body: (await response.json())?.data };
  };
  return { store, handler, request, answer, json, ...retrying };
}

describe("RetryCollectionHandler", () => {
  it("answers queued, skipped and more", async () => {
    const { answer } = aWorld(2);

    expect(await answer()).toEqual({ status: 200, body: { queued: 2, skipped: 0, more: false } });
  });

  it("takes the slug only: a body naming ids or handles changes nothing", async () => {
    const withBody = aWorld(2);
    const withoutBody = aWorld(2);
    const bare = withoutBody.request();
    delete (bare as { json?: unknown }).json;

    await withBody.handler.handle(withBody.request());
    await withoutBody.handler.handle(bare);

    expect(withBody.json).not.toHaveBeenCalled();
    const handlesOf = (built: ReturnType<typeof aWorld>) =>
      [...(built.retry.mock.calls[0]?.[0] ?? [])].sort();
    expect(handlesOf(withBody)).toEqual(["run-d0", "run-d1"]);
    expect(handlesOf(withoutBody)).toEqual(handlesOf(withBody));
  });

  it("refuses a collection the plugin does not translate", async () => {
    const { answer, retry } = aWorld(2);

    const refused = await answer({ collection_slug: "invoices" });

    expect(refused.status).toBe(400);
    expect(retry).not.toHaveBeenCalled();
  });

  it("answers nothing queued, and neither opens a transaction nor calls the runner, with no plan", async () => {
    const { handler, store, retry, request } = aWorld(0);
    const transaction = aRequestWithATransaction();
    const req = Object.assign(transaction.req, { routeParams: { collection_slug: "posts" } });

    const response = await handler.handle(req as PayloadRequest);

    expect((await response.json()).data).toEqual({ queued: 0, skipped: 0, more: false });
    expect(transaction.log).toEqual([]);
    expect(retry).not.toHaveBeenCalled();
    expect(store.calls.recordRequeued).toBe(0);
    void request;
  });

  it("takes at most maxDocumentsPerRequest runs, and says more", async () => {
    const { answer, retry, store } = aWorld(5, {}, 3);

    const response = await answer();

    expect(retry.mock.calls[0]?.[0]).toHaveLength(3);
    expect(response.body).toEqual({ queued: 3, skipped: 0, more: true });
    const untouched = store.rows.filter((row) => row.outcome === "failed");
    expect(untouched).toHaveLength(2);
  });

  it("says no more when the plan is exactly the limit", async () => {
    const { answer } = aWorld(3, {}, 3);

    expect((await answer()).body).toEqual({ queued: 3, skipped: 0, more: false });
  });

  it("counts the handles answered success as queued and the others as skipped", async () => {
    const { answer } = aWorld(3, { "run-d1": { success: false, error: "not_found" } });

    expect((await answer()).body).toEqual({ queued: 2, skipped: 1, more: false });
  });

  it("asks the operator right it was given before taking another editor's run", async () => {
    const someoneElses = () => {
      return failure("theirs", { requesterId: "u2", settledAt: new Date().toISOString() });
    };
    const without = aWorld(1);
    without.store.rows.push(someoneElses());
    const withTheRight = aWorld(1);
    withTheRight.store.rows.push(someoneElses());

    expect((await without.answer()).body).toEqual({ queued: 1, skipped: 0, more: false });
    world.manages = true;
    expect((await withTheRight.answer()).body).toEqual({ queued: 2, skipped: 0, more: false });
  });

  it("answers 501 for a runner that cannot retry", async () => {
    const { request, store } = aWorld(1);
    const handler = new RetryCollectionHandler(
      AVAILABLE,
      aRunnerFactory({ enqueue: vi.fn() } as never),
      () => store
    );

    expect((await handler.handle(request())).status).toBe(501);
  });

  it("nothing executes: no run, no enqueue", async () => {
    const { answer, runner } = aWorld(2);

    await answer();

    expect(runner.run).not.toHaveBeenCalled();
    expect(runner.enqueue).not.toHaveBeenCalled();
  });
});
