import type { CollectionSlug } from "payload";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { retryableForCaller } from "../retryableForCaller";
import {
  everyoneMayReadAndStart,
  failure,
  request,
  SINCE,
  storeWith,
  world,
} from "./fixtures.retryPlan";

vi.mock("../../../shared/payload/collections", () => ({
  visibleIds: (...args: unknown[]) => world.visible(...args),
}));
vi.mock("../../../shared/access/authorisedToStart", () => ({
  authorisedToStart: (...args: unknown[]) => world.access(...args),
}));

beforeEach(() => {
  world.readable = null;
  world.manages = false;
  everyoneMayReadAndStart();
});

async function callsFor(documents: number) {
  const store = storeWith(Array.from({ length: documents }, (_, n) => failure(`d${n}`)));
  await retryableForCaller({
    req: request,
    collectionSlug: "posts" as CollectionSlug,
    runs: store,
    mayManageJobs: async () => false,
    since: SINCE,
  });
  const reads = store.calls.findRecentlyUndeliveredInCollection + store.calls.findByDocuments;
  return reads + world.visible.mock.calls.length + world.access.mock.calls.length;
}

describe("what the plan costs", () => {
  it("makes one call when nothing failed", async () => {
    expect(await callsFor(0)).toBe(1);
  });

  it("makes at most five calls for 50 failed documents", async () => {
    expect(await callsFor(50)).toBeLessThanOrEqual(5);
  });

  it("makes at most fifteen calls for 500 failed documents", async () => {
    expect(await callsFor(500)).toBeLessThanOrEqual(15);
  });
});
