import type { CollectionSlug } from "payload";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { retryableForCaller } from "../retryableForCaller.js";
import {
  at,
  everyoneMayReadAndStart,
  failure,
  request,
  SINCE,
  storeWith,
  supersededBy,
  world,
} from "./fixtures.retryPlan.js";
import { runRow } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";

vi.mock("../../../shared/payload/collections.js", () => ({
  visibleIds: (...args: unknown[]) => world.visible(...args),
}));
vi.mock("../../../shared/access/authorisedToStart.js", () => ({
  authorisedToStart: (...args: unknown[]) => world.access(...args),
}));

beforeEach(() => {
  world.readable = null;
  world.manages = false;
  everyoneMayReadAndStart();
});

const planOf = (rows: ReturnType<typeof failure>[]) => {
  const store = storeWith(rows);
  const plan = () => {
    return retryableForCaller({
      req: request,
      collectionSlug: "posts" as CollectionSlug,
      runs: store,
      mayManageJobs: async () => world.manages,
      since: SINCE,
    });
  };
  return { store, plan };
};

const someoneElses = (id: string) => failure(id, { requesterId: "u2" });

describe("retryableForCaller", () => {
  it("takes a document whose newest run failed, and answers its handle", async () => {
    expect(await planOf([failure("d1")]).plan()).toEqual(["run-d1"]);
  });

  it("takes a document whose only row in the window is abandoned, and answers its handle", async () => {
    expect(await planOf([failure("d1", { outcome: "abandoned" })]).plan()).toEqual(["run-d1"]);
  });

  it("takes a document whose newest run is abandoned-only while an older run of it failed", async () => {
    const rows = [
      failure("d1", { handle: "old", queuedAt: at(0), settledAt: at(100) }),
      failure("d1", { handle: "new", queuedAt: at(200), outcome: "abandoned", settledAt: at(300) }),
    ];

    expect(await planOf(rows).plan()).toEqual(["new"]);
  });

  it("does not take a document whose failure a later delivered run replaced", async () => {
    expect(await planOf(supersededBy("d1")).plan()).toEqual([]);
  });

  it("does not take a document with a live row", async () => {
    const rows = [
      failure("d1", { handle: "old" }),
      runRow({
        collectionId: "d1",
        handle: "new",
        queuedAt: at(200),
        requesterId: "u1",
        requesterCollection: "users",
      }),
    ];

    expect(await planOf(rows).plan()).toEqual([]);
  });

  it("does not take a document whose newest run holds a cancelled row", async () => {
    const rows = [
      failure("d1", { targetLng: "de" }),
      failure("d1", { targetLng: "fr", outcome: "cancelled" }),
    ];

    expect(await planOf(rows).plan()).toEqual([]);
  });

  it("drops a document the caller cannot read, and counts it nowhere", async () => {
    world.readable = new Set(["seen"]);

    expect(await planOf([failure("seen"), failure("hidden")]).plan()).toEqual(["run-seen"]);
    expect(world.access).toHaveBeenCalledTimes(1);
    expect(
      world.access.mock.calls[0]?.[0].runs.map((run: { handle: string }) => run.handle)
    ).toEqual(["run-seen"]);
  });

  it("drops another editor's run for a caller without manageJobs", async () => {
    expect(await planOf([failure("mine"), someoneElses("theirs")]).plan()).toEqual(["run-mine"]);
  });

  it("takes another editor's run for a caller with manageJobs", async () => {
    world.manages = true;

    expect(await planOf([failure("mine"), someoneElses("theirs")]).plan()).toEqual([
      "run-mine",
      "run-theirs",
    ]);
  });

  it("drops a run with no requester, even for a caller with manageJobs", async () => {
    world.manages = true;
    const nobody = failure("d1", { requesterId: null, requesterCollection: null });

    expect(await planOf([nobody]).plan()).toEqual([]);
  });

  it("answers one handle per document", async () => {
    const rows = [
      failure("d1", { targetLng: "de" }),
      failure("d1", { targetLng: "fr" }),
      failure("d1", { targetLng: "es" }),
    ];

    expect(await planOf(rows).plan()).toEqual(["run-d1"]);
  });

  it("takes every qualifying document, with no cap", async () => {
    const rows = Array.from({ length: 700 }, (_, n) => failure(`d${n}`));

    expect(await planOf(rows).plan()).toHaveLength(700);
  });

  it("reads the candidates once, with the since it was given", async () => {
    const { store, plan } = planOf([failure("d1")]);
    const read = vi.spyOn(store, "findRecentlyUndeliveredInCollection");

    await plan();

    expect(read.mock.calls).toEqual([["posts", SINCE]]);
  });
});
