import { describe, expect, it, vi } from "vitest";
import type { Payload } from "payload";

import { PayloadRunRecordStore } from "../RunRecord.store.js";
import type { RunRecord } from "../RunRecord.types.js";

const SLUG = "translator-runs";
const POSTS = "posts" as RunRecord["collectionSlug"];

const payloadWith = (
  over: { find?: unknown; updateMany?: unknown } = {}
): { payload: Payload; find: ReturnType<typeof vi.fn>; updateMany: ReturnType<typeof vi.fn> } => {
  const find = (over.find ??
    vi.fn().mockResolvedValue({ docs: [], hasNextPage: false })) as ReturnType<typeof vi.fn>;
  const updateMany = (over.updateMany ?? vi.fn().mockResolvedValue([])) as ReturnType<typeof vi.fn>;
  return { payload: { find, db: { updateMany } } as unknown as Payload, find, updateMany };
};

const doc = (over: Record<string, unknown> = {}) => {
  return {
    id: "row-1",
    handle: "run-1",
    collectionSlug: "posts",
    collectionId: "d1",
    sourceLng: "en",
    targetLng: "de",
    queuedAt: "2026-10-26T10:00:00.000Z",
    ...over,
  };
};

describe("the run record store, for a retry", () => {
  describe("recordRequeued", () => {
    it("writes the progress columns of the named runs' failed and abandoned rows, in one write", async () => {
      const { payload, updateMany } = payloadWith();

      await new PayloadRunRecordStore(payload, SLUG).recordRequeued(["run-1", "run-2"]);

      expect(updateMany).toHaveBeenCalledTimes(1);
      expect(updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          collection: SLUG,
          where: {
            and: [
              { handle: { in: ["run-1", "run-2"] } },
              { outcome: { in: ["failed", "abandoned"] } },
            ],
          },
          data: {
            settledAt: null,
            outcome: null,
            error: null,
            startedAt: null,
            attempts: null,
          },
          returning: false,
        })
      );
    });

    it("makes no call for no handles", async () => {
      const { payload, updateMany } = payloadWith();

      await new PayloadRunRecordStore(payload, SLUG).recordRequeued([]);

      expect(updateMany).not.toHaveBeenCalled();
    });

    it("writes in chunks of 100 handles", async () => {
      const { payload, updateMany } = payloadWith();
      const handles = Array.from({ length: 250 }, (_, at) => `run-${at}`);

      await new PayloadRunRecordStore(payload, SLUG).recordRequeued(handles);

      const sizes = updateMany.mock.calls.map(([call]) => call.where.and[0].handle.in.length);
      expect(sizes).toEqual([100, 100, 50]);
    });

    it("writes under the store's transaction", async () => {
      const { payload, updateMany } = payloadWith();

      await new PayloadRunRecordStore(payload, SLUG, { transactionID: 7 }).recordRequeued([
        "run-1",
      ]);

      expect(updateMany.mock.calls[0]?.[0].req).toEqual({ transactionID: 7 });
    });

    it("writes under no transaction for a store with no scope", async () => {
      const { payload, updateMany } = payloadWith();

      await new PayloadRunRecordStore(payload, SLUG).recordRequeued(["run-1"]);

      expect(updateMany.mock.calls[0]?.[0].req.transactionID).toBeUndefined();
    });
  });

  describe("findByDocuments", () => {
    it("asks for every row of the named documents, newest run first", async () => {
      const { payload, find } = payloadWith();

      await new PayloadRunRecordStore(payload, SLUG).findByDocuments(POSTS, ["d1", "d2"]);

      expect(find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            and: [{ collectionSlug: { equals: "posts" } }, { collectionId: { in: ["d1", "d2"] } }],
          },
          sort: "-queuedAt",
          limit: 500,
        })
      );
    });

    it("says truncated exactly when Payload reports a next page", async () => {
      const cut = payloadWith({
        find: vi.fn().mockResolvedValue({ docs: [doc()], hasNextPage: true }),
      });
      const whole = payloadWith({
        find: vi.fn().mockResolvedValue({ docs: [doc()], hasNextPage: false }),
      });

      expect(
        (await new PayloadRunRecordStore(cut.payload, SLUG).findByDocuments(POSTS, ["d1"]))
          .truncated
      ).toBe(true);
      expect(
        (await new PayloadRunRecordStore(whole.payload, SLUG).findByDocuments(POSTS, ["d1"]))
          .truncated
      ).toBe(false);
    });

    it("reads nothing for no documents", async () => {
      const { payload, find } = payloadWith();

      expect(await new PayloadRunRecordStore(payload, SLUG).findByDocuments(POSTS, [])).toEqual({
        rows: [],
        truncated: false,
      });
      expect(find).not.toHaveBeenCalled();
    });
  });
});
