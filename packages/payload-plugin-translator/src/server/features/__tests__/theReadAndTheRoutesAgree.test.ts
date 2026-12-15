import type { PayloadRequest } from "payload";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { inMemoryRunRecordStore } from "../../modules/runs/__tests__/fixtures/inMemoryRunRecordStore.js";
import type { RunRecord } from "../../modules/runs/index.js";
import {
  at,
  everyoneMayReadAndStart,
  failure,
  supersededBy,
  world,
} from "../_lib/__tests__/fixtures.retryPlan.js";
import { aRetryingRunner } from "../_lib/__tests__/fixtures/aRetryingRunner.js";
import { aRunnerFactory, AVAILABLE } from "../retry-translation/__tests__/fixtures.js";

vi.mock("../../shared/payload/collections.js", () => ({
  visibleIds: (...args: unknown[]) => world.visible(...args),
}));
vi.mock("../../shared/access/authorisedToStart.js", () => ({
  authorisedToStart: (...args: unknown[]) => world.access(...args),
}));

const { RetryCollectionHandler } = await import("../retry-translation/collectionHandler.js");
const { GetCollectionStatusHandler } = await import("../get-collection-status/handler.js");

const HOURS = 3_600_000;
const WINDOW = 3 * 24 * HOURS;
const recently = () => new Date(Date.now() - HOURS).toISOString();

beforeEach(() => {
  world.readable = null;
  world.manages = false;
  everyoneMayReadAndStart();
});

const rowsOfAWorld = () => {
  const settledAt = recently();
  return [
    failure("failed-1", { settledAt }),
    failure("failed-2", { settledAt }),
    ...supersededBy("replaced").map((row) => ({ ...row, settledAt })),
    failure("someone-elses", { settledAt, requesterId: "u2" }),
    failure("hidden", { settledAt, queuedAt: at(5) }),
    failure("too-old", { settledAt: new Date(Date.now() - 30 * 24 * HOURS).toISOString() }),
  ];
};

const requestFor = (params: Record<string, string>) => {
  return {
    payload: { db: {} },
    user: { id: "u1", collection: "users" },
    routeParams: params,
  } as unknown as PayloadRequest;
};

function aStatusRead(over: { retry?: boolean; bulk?: boolean; rows?: RunRecord[] } = {}) {
  const store = inMemoryRunRecordStore();
  const { retry = true, bulk = true, rows = rowsOfAWorld() } = over;
  store.rows.push(...rows);
  const handler = new GetCollectionStatusHandler(
    {
      availableCollections: new Set(["posts"]),
      failedWindowMs: WINDOW,
      countRetryableWith: retry
        ? { mayManageJobs: async () => world.manages, mayTranslateInBulk: async () => bulk }
        : undefined,
    },
    () => store
  );
  const read = async () => {
    const response = await handler.handle(requestFor({ collection_slug: "posts" }));
    return (await response.json()).data;
  };
  return { store, read };
}

const retriedByTheRoute = async (store: ReturnType<typeof inMemoryRunRecordStore>) => {
  const { runner } = aRetryingRunner();
  const route = new RetryCollectionHandler(
    {
      ...AVAILABLE,
      failedWindowMs: WINDOW,
      maxDocumentsPerRequest: 1000,
      mayManageJobs: async () => world.manages,
    },
    aRunnerFactory(runner),
    () => store
  );
  const response = await route.handle(requestFor({ collection_slug: "posts" }));
  const { queued, skipped } = (await response.json()).data;
  return queued + skipped;
};

describe("the count on the status read and the collection route agree", () => {
  it("count the same documents for one world, with an uncapped route", async () => {
    world.readable = new Set(["failed-1", "failed-2", "replaced", "someone-elses", "too-old"]);
    const { read, store } = aStatusRead();
    const counted = (await read()).retry.documents;

    expect(counted).toBe(2);
    expect(await retriedByTheRoute(store)).toBe(counted);
  });

  it("count a caller with manageJobs the same way on both sides", async () => {
    world.manages = true;
    const { read, store } = aStatusRead();
    const counted = (await read()).retry.documents;

    expect(counted).toBe(4);
    expect(await retriedByTheRoute(store)).toBe(counted);
  });

  it("count and retry a document whose only row in the window is abandoned", async () => {
    const { read, store } = aStatusRead({
      rows: [failure("given-up", { settledAt: recently(), outcome: "abandoned" })],
    });

    expect((await read()).retry.documents).toBe(1);
    expect(await retriedByTheRoute(store)).toBe(1);
  });

  it("leave the field out when the runner declares no retry", async () => {
    const { read } = aStatusRead({ retry: false });

    expect(await read()).not.toHaveProperty("retry");
  });

  it("leave the field out for a caller without the right to translate in bulk", async () => {
    const { read } = aStatusRead({ bulk: false });

    expect(await read()).not.toHaveProperty("retry");
  });

  it("make no store call beyond today's when the field is left out", async () => {
    const { read, store } = aStatusRead({ retry: false });

    await read();

    expect(store.calls).toEqual({
      findRecentlyUndeliveredInCollection: 1,
      findByDocuments: 0,
      recordRequeued: 0,
    });
  });
});
