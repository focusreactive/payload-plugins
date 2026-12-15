import { storedKeyOf } from "../../../../core/domain/document-address/index.js";
import { describe, it, expect, vi } from "vitest";
import type { Payload } from "payload";

import { PayloadRunRecordStore } from "../RunRecord.store.js";
import type { RunIdentity, RunRecord } from "../RunRecord.types.js";

const SLUG = "translator-runs";

const identity = (over: Partial<RunIdentity> = {}): RunIdentity => ({
  handle: "run-1",
  document: storedKeyOf({ kind: "collection", collection: "posts", id: "d1" }),
  sourceLng: "en",
  targetLng: "de",
  filters: null,
  lists: null,
  publishOnTranslation: false,
  requesterId: null,
  requesterCollection: null,
  queuedAt: "2026-10-26T10:00:00.000Z",
  ...over,
});

const { document: _stored, ...identityDetails } = identity();

const record = (over: Partial<RunRecord> = {}): RunRecord => ({
  ...identityDetails,
  collectionSlug: "posts" as RunRecord["collectionSlug"],
  collectionId: "d1",
  startedAt: null,
  settledAt: null,
  outcome: null,
  error: null,
  attempts: null,
  ...over,
});

const theKey = { handle: "run-1", targetLng: "de" };
const KEY_WHERE = { and: [{ handle: { equals: "run-1" } }, { targetLng: { equals: "de" } }] };

const payloadWith = (over: Partial<Record<"find" | "create" | "update" | "delete", unknown>>) => {
  const spies = {
    updateMany: vi.fn().mockResolvedValue(null),
    find: vi.fn().mockResolvedValue({ docs: [] }),
    create: vi.fn().mockResolvedValue({ id: "row-1" }),
    update: vi.fn().mockResolvedValue({ docs: [{ id: "row-1" }] }),
    delete: vi.fn().mockResolvedValue({ docs: [] }),
    ...over,
  };
  const { updateMany, ...payloadApi } = spies;
  return { payload: { ...payloadApi, db: { updateMany } } as unknown as Payload, spies };
};

describe("the run record store", () => {
  describe("recording that a locale is queued", () => {
    it("creates a row when the key names nothing yet, with no progress on it", async () => {
      const { payload, spies } = payloadWith({});

      await new PayloadRunRecordStore(payload, SLUG).recordQueued(identity());

      expect(spies.create).toHaveBeenCalledTimes(1);
      expect(spies.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            handle: "run-1",
            startedAt: null,
            settledAt: null,
            outcome: null,
            error: null,
            attempts: null,
          }),
        })
      );
    });

    it("leaves a key already recorded exactly as it stands", async () => {
      const { payload, spies } = payloadWith({
        find: vi.fn().mockResolvedValue({
          docs: [
            {
              id: "row-9",
              collectionSlug: "posts",
              collectionId: "d1",
              startedAt: "2026-10-26T10:01:00.000Z",
            },
          ],
        }),
      });

      await new PayloadRunRecordStore(payload, SLUG).recordQueued(identity());

      expect(spies.create, "an existing row is not replaced").not.toHaveBeenCalled();
      expect(spies.update, "nor patched back to empty").not.toHaveBeenCalled();
    });

    it("replaces a row whose key names a different document, because the handle came round again", async () => {
      const { payload, spies } = payloadWith({
        find: vi.fn().mockResolvedValue({
          docs: [{ id: "row-9", collectionSlug: "posts", collectionId: "an-older-document" }],
        }),
      });

      await new PayloadRunRecordStore(payload, SLUG).recordQueued(identity());

      expect(
        spies.update,
        "a SQL store hands a deleted row's id back out, so a later run can be named by it"
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "row-9",
          data: expect.objectContaining({ collectionId: "d1", startedAt: null }),
        })
      );
    });

    it("names a row by handle and target locale together, never by handle alone", async () => {
      const { payload, spies } = payloadWith({});

      await new PayloadRunRecordStore(payload, SLUG).recordQueued(identity());

      expect(spies.find).toHaveBeenCalledWith(expect.objectContaining({ where: KEY_WHERE }));
    });

    it("lets the winner's row stand when another writer took the key first", async () => {
      const find = vi
        .fn()
        .mockResolvedValueOnce({ docs: [] })
        .mockResolvedValueOnce({ docs: [{ id: "theirs" }] });
      const { payload, spies } = payloadWith({
        find,
        create: vi.fn().mockRejectedValue(new Error("duplicate key")),
      });

      await new PayloadRunRecordStore(payload, SLUG).recordQueued(identity());

      expect(
        spies.update,
        "the winner wrote the same identity we would have"
      ).not.toHaveBeenCalled();
    });

    it("gives up loudly when the create failed for a reason that is not a lost race", async () => {
      const boom = new Error("disk is full");
      const { payload } = payloadWith({ create: vi.fn().mockRejectedValue(boom) });

      await expect(new PayloadRunRecordStore(payload, SLUG).recordQueued(identity())).rejects.toBe(
        boom
      );
    });

    it("joins the caller's transaction, so a rolled-back save takes the row with it", async () => {
      const { payload, spies } = payloadWith({});

      await new PayloadRunRecordStore(payload, SLUG, { transactionID: "tx-1" }).recordQueued(
        identity()
      );

      expect(spies.create).toHaveBeenCalledWith(
        expect.objectContaining({ req: { transactionID: "tx-1" } })
      );
    });
  });

  describe("stamping and settling", () => {
    it("stamps the start against the key alone, creating nothing, and reopens what had ended", async () => {
      const { payload, spies } = payloadWith({});

      await new PayloadRunRecordStore(payload, SLUG).recordStarted(theKey, {
        startedAt: "2026-10-26T10:01:00.000Z",
        attempts: 1,
      });

      expect(spies.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: KEY_WHERE,
          data: {
            startedAt: "2026-10-26T10:01:00.000Z",
            attempts: 1,
            // A retry keeps the handle it repeats, so a row left closed would keep the outcome
            // the retry was started to replace.
            settledAt: null,
            outcome: null,
            error: null,
          },
        })
      );
      expect(
        spies.create,
        "a locale nobody queued gets no row from a stamp"
      ).not.toHaveBeenCalled();
    });

    it("settles against the key alone, so the run's other locales are untouched", async () => {
      const { payload, spies } = payloadWith({});

      await new PayloadRunRecordStore(payload, SLUG).recordSettled(theKey, {
        settledAt: "2026-10-26T10:02:00.000Z",
        outcome: "failed",
        error: "it broke",
      });

      expect(spies.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: KEY_WHERE,
          data: { settledAt: "2026-10-26T10:02:00.000Z", outcome: "failed", error: "it broke" },
        })
      );
    });

    it("settles again over a row already settled, because the later report is what happened", async () => {
      const { payload, spies } = payloadWith({
        find: vi.fn().mockResolvedValue({ docs: [{ id: "row-1", outcome: "cancelled" }] }),
      });

      await new PayloadRunRecordStore(payload, SLUG).recordSettled(theKey, {
        settledAt: "2026-10-26T10:03:00.000Z",
        outcome: "delivered",
        error: null,
      });

      expect(spies.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ outcome: "delivered" }) })
      );
    });

    it("joins the caller's transaction when settling", async () => {
      const { payload, spies } = payloadWith({});

      await new PayloadRunRecordStore(payload, SLUG, { transactionID: "tx-2" }).recordSettled(
        theKey,
        { settledAt: "2026-10-26T10:02:00.000Z", outcome: "delivered", error: null }
      );

      expect(spies.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ req: { transactionID: "tx-2" } })
      );
    });
  });

  describe("reading a document's rows", () => {
    it("asks about a document by collection and id together", async () => {
      const { payload, spies } = payloadWith({});

      await new PayloadRunRecordStore(payload, SLUG).findByDocument(
        storedKeyOf({ kind: "collection", collection: "posts", id: "d1" })
      );

      expect(spies.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            and: [{ collectionSlug: { equals: "posts" } }, { collectionId: { equals: "d1" } }],
          },
        })
      );
    });

    it("asks about a global by the key it is stored under", async () => {
      const { payload, spies } = payloadWith({});

      await new PayloadRunRecordStore(payload, SLUG).findByDocument(
        storedKeyOf({ kind: "global", global: "header" })
      );

      expect(spies.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            and: [
              { collectionSlug: { equals: "global:header" } },
              { collectionId: { equals: "global" } },
            ],
          },
        })
      );
    });

    it("asks for the live rows of a global, every unsettled one, by the key it is stored under", async () => {
      const { payload, spies } = payloadWith({});

      await new PayloadRunRecordStore(payload, SLUG).findLiveByDocument(
        storedKeyOf({ kind: "global", global: "header" })
      );

      expect(spies.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            and: [
              {
                and: [
                  { collectionSlug: { equals: "global:header" } },
                  { collectionId: { equals: "global" } },
                ],
              },
              { settledAt: { exists: false } },
            ],
          },
        })
      );
    });

    it("returns every live row of the document, not only the newest", async () => {
      const live = [record({ handle: "run-1" }), record({ handle: "run-2", targetLng: "fr" })];
      const { payload } = payloadWith({
        find: vi
          .fn()
          .mockResolvedValue({ docs: live.map((row, index) => ({ id: `r${index}`, ...row })) }),
      });

      const found = await new PayloadRunRecordStore(payload, SLUG).findLiveByDocument(
        storedKeyOf({ kind: "global", global: "header" })
      );

      expect(found.map((row) => row.handle)).toEqual(["run-1", "run-2"]);
    });

    it("reads a row back as the record that was stored", async () => {
      const stored = record({ outcome: "delivered", settledAt: "2026-10-26T10:05:00.000Z" });
      const { payload } = payloadWith({
        find: vi.fn().mockResolvedValue({ docs: [{ id: "row-1", ...stored }] }),
      });

      const [found] = await new PayloadRunRecordStore(payload, SLUG).findByDocument(
        storedKeyOf({ kind: "collection", collection: "posts", id: "d1" })
      );

      expect(found).toMatchObject({ handle: "run-1", targetLng: "de", outcome: "delivered" });
    });
  });

  describe("reading what a run or a collection holds", () => {
    it("asks about several handles in one question", async () => {
      const { payload, spies } = payloadWith({});

      await new PayloadRunRecordStore(payload, SLUG).findByHandles(["a", "b"]);

      expect(spies.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { handle: { in: ["a", "b"] } } })
      );
    });

    it("asks nothing at all when no handle was named", async () => {
      const { payload, spies } = payloadWith({});

      const found = await new PayloadRunRecordStore(payload, SLUG).findByHandles([]);

      expect(found).toEqual([]);
      expect(spies.find).not.toHaveBeenCalled();
    });

    it("answers with no row for a handle nothing holds, rather than an invented one", async () => {
      const { payload } = payloadWith({
        find: vi
          .fn()
          .mockResolvedValue({ docs: [{ id: "row-1", ...record({ handle: "known" }) }] }),
      });

      const found = await new PayloadRunRecordStore(payload, SLUG).findByHandles([
        "known",
        "a-stranger",
      ]);

      expect(found.map((row) => row.handle)).toEqual(["known"]);
    });

    it("asks for a collection's work in flight by the absence of a settlement", async () => {
      const { payload, spies } = payloadWith({});

      await new PayloadRunRecordStore(payload, SLUG).findLiveInCollection(
        "posts" as RunRecord["collectionSlug"]
      );

      expect(spies.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            and: [{ collectionSlug: { equals: "posts" } }, { settledAt: { exists: false } }],
          },
        })
      );
    });

    it("asks about named documents by both halves of the key and the absence of a settlement", async () => {
      const { payload, spies } = payloadWith({});

      await new PayloadRunRecordStore(payload, SLUG).findLiveForDocuments(
        "posts" as RunRecord["collectionSlug"],
        ["d1", "d2"]
      );

      expect(spies.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            and: [
              { collectionSlug: { equals: "posts" } },
              { collectionId: { in: ["d1", "d2"] } },
              { settledAt: { exists: false } },
            ],
          },
        })
      );
    });

    it("asks nothing at all when no document was named", async () => {
      const { payload, spies } = payloadWith({});

      const found = await new PayloadRunRecordStore(payload, SLUG).findLiveForDocuments(
        "posts" as RunRecord["collectionSlug"],
        []
      );

      expect(found).toEqual([]);
      expect(spies.find).not.toHaveBeenCalled();
    });

    it("asks for a collection's recent undelivered runs, failed and abandoned, by moment", async () => {
      const { payload, spies } = payloadWith({});

      await new PayloadRunRecordStore(payload, SLUG).findRecentlyUndeliveredInCollection(
        "posts" as RunRecord["collectionSlug"],
        new Date("2026-10-20T00:00:00.000Z")
      );

      expect(spies.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            and: [
              { collectionSlug: { equals: "posts" } },
              { outcome: { in: ["failed", "abandoned"] } },
              { settledAt: { greater_than: "2026-10-20T00:00:00.000Z" } },
            ],
          },
        })
      );
    });

    it("asks for these documents' rows that are live, or settled since without delivering", async () => {
      const { payload, spies } = payloadWith({});

      await new PayloadRunRecordStore(payload, SLUG).findLiveOrUndeliveredSince(
        "posts" as RunRecord["collectionSlug"],
        ["d1", "d2"],
        new Date("2026-10-20T00:00:00.000Z")
      );

      expect(spies.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            and: [
              { collectionSlug: { equals: "posts" } },
              { collectionId: { in: ["d1", "d2"] } },
              {
                or: [
                  { settledAt: { exists: false } },
                  {
                    and: [
                      { outcome: { in: ["failed", "abandoned"] } },
                      { settledAt: { greater_than: "2026-10-20T00:00:00.000Z" } },
                    ],
                  },
                ],
              },
            ],
          },
        })
      );
    });

    it("asks for these documents' rows that delivered since", async () => {
      const { payload, spies } = payloadWith({});

      await new PayloadRunRecordStore(payload, SLUG).findDeliveredSince(
        "posts" as RunRecord["collectionSlug"],
        ["d1"],
        new Date("2026-10-20T00:00:00.000Z")
      );

      expect(spies.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            and: [
              { collectionSlug: { equals: "posts" } },
              { collectionId: { in: ["d1"] } },
              { outcome: { equals: "delivered" } },
              { settledAt: { greater_than: "2026-10-20T00:00:00.000Z" } },
            ],
          },
        })
      );
    });

    it("asks nothing for no documents", async () => {
      const { payload, spies } = payloadWith({});
      const store = new PayloadRunRecordStore(payload, SLUG);
      const since = new Date("2026-10-20T00:00:00.000Z");
      const posts = "posts" as RunRecord["collectionSlug"];

      expect(await store.findLiveOrUndeliveredSince(posts, [], since)).toStrictEqual([]);
      expect(await store.findDeliveredSince(posts, [], since)).toStrictEqual([]);
      expect(spies.find).not.toHaveBeenCalled();
    });

    it("bounds every read, because nothing prunes the rows", async () => {
      const find = vi.fn().mockResolvedValue({ docs: [] });
      const { payload } = payloadWith({ find });
      const store = new PayloadRunRecordStore(payload, SLUG);

      await store.findLiveInCollection("posts" as RunRecord["collectionSlug"]);
      await store.findByDocument(
        storedKeyOf({ kind: "collection", collection: "posts", id: "d1" })
      );

      for (const [asked] of find.mock.calls) {
        expect(asked.limit, "a read with no limit grows with the table").toBeGreaterThan(0);
        expect(asked.pagination, "and pagination off with no limit is unbounded").not.toBe(false);
      }
    });

    it("names the order every bounded read keeps, so the rows it drops are the oldest", async () => {
      const find = vi.fn().mockResolvedValue({ docs: [] });
      const { payload } = payloadWith({ find });
      const store = new PayloadRunRecordStore(payload, SLUG);

      await store.findLiveInCollection("posts" as RunRecord["collectionSlug"]);
      await store.findByDocument(
        storedKeyOf({ kind: "collection", collection: "posts", id: "d1" })
      );

      for (const [asked] of find.mock.calls) {
        expect(
          asked.sort,
          "a limit with no order keeps an arbitrary page, so a busy collection hides its newest runs"
        ).toBe("-queuedAt");
      }
    });
  });

  describe("deleting a document's rows", () => {
    it("stays outside the caller's transaction, so a failed cleanup cannot undo their delete", async () => {
      const { payload, spies } = payloadWith({});

      await new PayloadRunRecordStore(payload, SLUG, { transactionID: "tx-1" }).deleteByDocument(
        storedKeyOf({ kind: "collection", collection: "posts", id: "d1" })
      );

      expect(spies.delete).toHaveBeenCalledWith(
        expect.not.objectContaining({ req: expect.anything() })
      );
    });
  });
});
