import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PayloadRunRecordStore } from "../../../../../packages/payload-plugin-translator/src/server/modules/runs/RunRecord.store";
import { createPayloadJobsRunner } from "@focus-reactive/payload-plugin-translator";
import { bootTestPayload, type TestPayload } from "./bootTestPayload";

const RUNS = "translator-runs";
const BEFORE = "2026-10-27T10:01:00.000Z";

type Seed = {
  handle: string;
  targetLng: string;
  collectionId?: string;
  queuedAt?: string;
  startedAt?: string | null;
  settledAt?: string | null;
  outcome?: string | null;
  error?: string | null;
  attempts?: number | null;
};

let ctx: TestPayload;
let store: PayloadRunRecordStore;

const seed = (row: Seed) => {
  return ctx.payload.create({
    collection: RUNS,
    data: {
      collectionSlug: "docs",
      collectionId: "doc-1",
      sourceLng: "en",
      publishOnTranslation: false,
      queuedAt: "2026-10-27T10:00:00.000Z",
      ...row,
    },
  });
};

const rowOf = async (handle: string, targetLng: string) => {
  const found = await ctx.payload.find({
    collection: RUNS,
    where: { and: [{ handle: { equals: handle } }, { targetLng: { equals: targetLng } }] },
    limit: 1,
  });
  return found.docs[0] as unknown as Record<string, unknown>;
};

const settledWith = (outcome: string, settledAt: string, over: Partial<Seed> = {}) => {
  return {
    startedAt: BEFORE,
    settledAt,
    outcome,
    attempts: 2,
    error: outcome === "failed" ? "boom" : null,
    ...over,
  };
};

beforeAll(async () => {
  ctx = await bootTestPayload({ runner: createPayloadJobsRunner({ autoRun: false }) });
  store = new PayloadRunRecordStore(ctx.payload, RUNS);
}, 120_000);
afterAll(async () => {
  await ctx?.cleanup();
});

describe("recordRequeued, on the real run-record collection", () => {
  it("clears exactly the failed and abandoned rows of the named handles", async () => {
    await seed({ handle: "t2", targetLng: "de", ...settledWith("failed", BEFORE) });
    await seed({ handle: "t2", targetLng: "fr", ...settledWith("abandoned", BEFORE) });
    await seed({ handle: "t2", targetLng: "it", startedAt: BEFORE, attempts: 1 });
    await seed({ handle: "t2", targetLng: "pt", ...settledWith("delivered", BEFORE) });
    await seed({ handle: "t2", targetLng: "nl", ...settledWith("cancelled", BEFORE) });
    await seed({ handle: "other-run", targetLng: "de", ...settledWith("failed", BEFORE) });

    await store.recordRequeued(["t2"]);

    for (const targetLng of ["de", "fr"]) {
      expect(await rowOf("t2", targetLng)).toMatchObject({
        settledAt: null,
        outcome: null,
        error: null,
        startedAt: null,
        attempts: null,
      });
    }
    expect(await rowOf("t2", "it")).toMatchObject({
      startedAt: BEFORE,
      attempts: 1,
      outcome: null,
    });
    expect(await rowOf("t2", "pt")).toMatchObject({ outcome: "delivered" });
    expect(await rowOf("t2", "nl")).toMatchObject({ outcome: "cancelled" });
    expect(await rowOf("other-run", "de")).toMatchObject({ outcome: "failed", attempts: 2 });
  });

  it("clears every handle of a call in one go, across chunks", async () => {
    const handles = Array.from({ length: 130 }, (_, n) => `bulk-${n}`);
    for (let at = 0; at < handles.length; at += 50) {
      await Promise.all(
        handles
          .slice(at, at + 50)
          .map((handle) => seed({ handle, targetLng: "de", ...settledWith("failed", BEFORE) }))
      );
    }

    await store.recordRequeued(handles);

    expect(await rowOf("bulk-0", "de")).toMatchObject({ outcome: null, settledAt: null });
    expect(await rowOf("bulk-129", "de")).toMatchObject({ outcome: null, settledAt: null });
  });

  it("does nothing for no handles and for a handle it has never seen", async () => {
    await store.recordRequeued([]);
    await store.recordRequeued(["nobody"]);
  });
});

describe("findByDocuments, on the real run-record collection", () => {
  const many = (count: number, make: (n: number) => Seed) => {
    return Array.from({ length: count }, (_, n) => make(n));
  };
  const seedAll = async (rows: Seed[]) => {
    for (let at = 0; at < rows.length; at += 50) {
      await Promise.all(rows.slice(at, at + 50).map(seed));
    }
  };

  it("answers every row of a document, truncated when there are more than one read holds", async () => {
    await seedAll(
      many(501, (n) => ({
        handle: "wide",
        targetLng: `l${n}`,
        collectionId: "wide-doc",
        ...settledWith("failed", BEFORE),
      }))
    );

    await seed({
      handle: "narrow",
      targetLng: "de",
      collectionId: "narrow-doc",
      ...settledWith("failed", BEFORE),
    });

    const wide = await store.findByDocuments("docs" as never, ["wide-doc"]);
    const narrow = await store.findByDocuments("docs" as never, ["narrow-doc"]);

    expect(wide.rows).toHaveLength(500);
    expect(wide.truncated).toBe(true);
    expect(narrow.rows).toHaveLength(1);
    expect(narrow.truncated).toBe(false);
  });
});
