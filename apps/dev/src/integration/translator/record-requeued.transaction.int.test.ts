import { createPayloadJobsRunner } from "@focus-reactive/payload-plugin-translator";
import { commitTransaction, initTransaction, killTransaction, type PayloadRequest } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PayloadRunRecordStore } from "../../../../../packages/payload-plugin-translator/src/server/modules/runs/RunRecord.store";
import { bootTestPayload, type TestPayload } from "./bootTestPayload";

const RUNS = "translator-runs";

let ctx: TestPayload;

const rowOf = async (handle: string) => {
  const found = await ctx.payload.find({
    collection: RUNS,
    where: { handle: { equals: handle } },
    limit: 1,
  });
  return found.docs[0] as unknown as Record<string, unknown> | undefined;
};

const seedFailed = (handle: string) => {
  return ctx.payload.create({
    collection: RUNS,
    data: {
      handle,
      targetLng: "de",
      collectionSlug: "docs",
      collectionId: "doc-1",
      sourceLng: "en",
      publishOnTranslation: false,
      queuedAt: "2026-10-27T10:00:00.000Z",
      startedAt: "2026-10-27T10:01:00.000Z",
      settledAt: "2026-10-27T10:02:00.000Z",
      outcome: "failed",
      attempts: 2,
      error: "boom",
    },
  });
};

beforeAll(async () => {
  ctx = await bootTestPayload({
    runner: createPayloadJobsRunner({ autoRun: false }),
    transactions: true,
  });
}, 120_000);
afterAll(async () => {
  await ctx?.cleanup();
});

describe("recordRequeued under the caller's transaction", () => {
  it("is undone by a rollback and kept by a commit", async () => {
    await seedFailed("tx-undone");
    await seedFailed("tx-kept");
    const req = { payload: ctx.payload } as PayloadRequest;
    const began = await initTransaction(req);
    const inTransaction = new PayloadRunRecordStore(ctx.payload, RUNS, {
      transactionID: req.transactionID as string,
    });

    await inTransaction.recordRequeued(["tx-undone"]);
    await killTransaction(req);

    expect(began, "the adapter keeps a transaction").toBe(true);
    expect(await rowOf("tx-undone")).toMatchObject({ outcome: "failed", attempts: 2 });

    const own = { payload: ctx.payload } as PayloadRequest;
    await initTransaction(own);
    const committing = new PayloadRunRecordStore(ctx.payload, RUNS, {
      transactionID: own.transactionID as string,
    });
    await committing.recordRequeued(["tx-kept"]);
    await commitTransaction(own);

    expect(await rowOf("tx-kept")).toMatchObject({ outcome: null, attempts: null });
  });
});
