import { storedKeyOf } from "../../../../core/domain/document-address/index.js";
import { describe, it, expect, vi } from "vitest";
import type { Field } from "payload";
import { APIError } from "payload";

import { TranslatorBug } from "../../../../core/errors/index.js";
import type { ProvenanceReceipt } from "../../../../core/domain/provenance/index.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";

import { DocumentStaleness } from "../DocumentStaleness.service.js";
import type { DocumentStalenessIo } from "../DocumentStaleness.service.js";
import { ProvenanceRecorder } from "../ProvenanceRecorder.service.js";
import { asHash } from "../../../../core/domain/provenance/__tests__/fixtures/claims.js";
import { storeDouble } from "../../../../core/domain/provenance/__tests__/fixtures/provenanceStore.js";
import { fingerprintsOf } from "./fixtures/fingerprinter.js";

const hashed = (fields: Record<string, string>) =>
  Object.fromEntries(Object.entries(fields).map(([address, seed]) => [address, asHash(seed)]));

const COLLECTION = "posts";
const schema: Field[] = [{ name: "title", type: "text", localized: true }];
const schemaMap = new Map([[COLLECTION, schema]]) as CollectionSchemaMap;
const sourceDoc = { id: "1", title: "Hello" };

const makeStore = storeDouble;

function makeIo(
  read: (args: { locale: string }) => Promise<Record<string, unknown> | null>
): DocumentStalenessIo & { logger: { error: ReturnType<typeof vi.fn> } } {
  return {
    logger: { error: vi.fn() },
    readSource: vi.fn(({ locale }: { locale: string }) => read({ locale })),
    fingerprintOf: fingerprintsOf(schemaMap),
  };
}

const record = (over: Partial<ProvenanceReceipt> = {}): ProvenanceReceipt => ({
  collectionSlug: COLLECTION,
  documentId: "1",
  targetLocale: "de",
  sourceLocale: "en",
  sourceFingerprint: hashed({ title: "ace" }),
  translatedAt: "2026-07-15T00:00:00.000Z",
  ...over,
});

describe("DocumentStaleness", () => {
  it("measures against exactly what a recorder captured — one fingerprinter, two halves", async () => {
    const recorder = new ProvenanceRecorder(
      makeStore(),
      {},
      {
        logger: { error: vi.fn() },
        fingerprintOf: fingerprintsOf(schemaMap),
      }
    );
    const whatTheRunClaimed = recorder.captureFingerprint(
      { kind: "collection", collection: COLLECTION, id: "1" },
      sourceDoc
    );
    expect(whatTheRunClaimed).toEqual(expect.objectContaining({ title: expect.any(String) }));

    const storeOf = () =>
      makeStore({
        findByDocument: vi
          .fn()
          .mockResolvedValue([record({ sourceFingerprint: whatTheRunClaimed! })]),
      });

    const unchanged = await new DocumentStaleness(
      storeOf(),
      {},
      makeIo(async () => sourceDoc)
    ).getStaleness({ kind: "collection", collection: COLLECTION, id: "1" }, "en");
    expect(unchanged).toEqual([
      {
        targetLocale: "de",
        sourceLocale: "en",
        isStale: false,
        translatedAt: record().translatedAt,
        changedLeaves: [],
      },
    ]);

    const drifted = await new DocumentStaleness(
      storeOf(),
      {},
      makeIo(async () => ({ id: "1", title: "Changed" }))
    ).getStaleness({ kind: "collection", collection: COLLECTION, id: "1" }, "en");
    expect(drifted[0].isStale).toBe(true);
  });

  it("names the leaves that moved, so a field tree can mark them", async () => {
    const store = makeStore({
      findByDocument: vi
        .fn()
        .mockResolvedValue([record({ sourceFingerprint: hashed({ title: "ace" }) })]),
    });
    const staleness = new DocumentStaleness(
      store,
      {},
      makeIo(async () => ({ id: "1", title: "Moved on" }))
    );

    expect(
      (
        await staleness.getStaleness({ kind: "collection", collection: COLLECTION, id: "1" }, "en")
      )[0].changedLeaves
    ).toEqual(["title"]);
  });

  it("names no leaves when nothing can be read from the receipt", async () => {
    const store = makeStore({
      findByDocument: vi.fn().mockResolvedValue([record({ sourceFingerprint: null })]),
    });
    const staleness = new DocumentStaleness(
      store,
      {},
      makeIo(async () => sourceDoc)
    );

    const [locale] = await staleness.getStaleness(
      { kind: "collection", collection: COLLECTION, id: "1" },
      "en"
    );

    expect(locale.isStale, "a digest still says the document moved").toBe(true);
    expect(locale.changedLeaves, "but not where").toBeUndefined();
  });

  it("current original: reports no locale, and logs, when it cannot be read", async () => {
    const store = makeStore({
      findByDocument: vi
        .fn()
        .mockResolvedValue([
          record({ targetLocale: "de" }),
          record({ targetLocale: "fr", sourceLocale: "it" }),
        ]),
    });
    const io = makeIo(async ({ locale }) =>
      locale === "en" ? Promise.reject(new APIError("relation does not exist")) : sourceDoc
    );
    const staleness = new DocumentStaleness(store, {}, io);

    const locales = await staleness.getStaleness(
      { kind: "collection", collection: COLLECTION, id: "1" },
      "en"
    );

    expect(locales, "every receipt is judged against the one original").toEqual([]);
    expect(io.readSource).toHaveBeenCalledOnce();
    expect(io.logger.error).toHaveBeenCalled();
  });

  it("current original: judges every receipt against it, read once, naming the receipt's own locale", async () => {
    const english = { id: "1", title: "Hello" };
    const german = { id: "1", title: "Hallo" };
    const hashes = fingerprintsOf(schemaMap);
    const store = makeStore({
      findByDocument: vi.fn().mockResolvedValue([
        record({
          targetLocale: "fr",
          sourceLocale: "en",
          sourceFingerprint: hashes(
            { kind: "collection", collection: COLLECTION, id: "1" },
            english
          )!,
        }),
        record({
          targetLocale: "it",
          sourceLocale: "de",
          sourceFingerprint: hashes(
            { kind: "collection", collection: COLLECTION, id: "1" },
            german
          )!,
        }),
      ]),
    });
    const io = makeIo(async ({ locale }) => (locale === "de" ? german : english));

    const locales = await new DocumentStaleness(store, {}, io).getStaleness(
      { kind: "collection", collection: COLLECTION, id: "1" },
      "de"
    );

    expect(io.readSource).toHaveBeenCalledOnce();
    expect(io.readSource).toHaveBeenCalledWith(expect.objectContaining({ locale: "de" }));
    expect(locales).toEqual([
      expect.objectContaining({
        targetLocale: "fr",
        sourceLocale: "en",
        isStale: true,
        changedLeaves: ["title"],
      }),
      expect.objectContaining({
        targetLocale: "it",
        sourceLocale: "de",
        isStale: false,
        changedLeaves: [],
      }),
    ]);
  });

  it("current original: reads nothing for a document with no receipts", async () => {
    const io = makeIo(async () => sourceDoc);

    await expect(
      new DocumentStaleness(makeStore(), {}, io).getStaleness(
        { kind: "collection", collection: COLLECTION, id: "1" },
        "de"
      )
    ).resolves.toEqual([]);
    expect(io.readSource).not.toHaveBeenCalled();
  });

  it("lets a foreign failure out when the caller is in a transaction", async () => {
    const fromPayload = new APIError("relation does not exist");
    const store = makeStore({ findByDocument: vi.fn().mockResolvedValue([record()]) });
    const io = makeIo(async () => {
      throw fromPayload;
    });
    const staleness = new DocumentStaleness(store, { transactionID: "tx-1" }, io);

    await expect(
      staleness.getStaleness({ kind: "collection", collection: COLLECTION, id: "1" }, "en"),
      "the read ran inside the caller's transaction, which Payload has now rolled back"
    ).rejects.toBe(fromPayload);
  });

  it("swallows one of ours even inside the caller's transaction", async () => {
    const store = makeStore({ findByDocument: vi.fn().mockResolvedValue([record()]) });
    const io = makeIo(async () => {
      throw new TranslatorBug("fingerprint blew up");
    });
    const staleness = new DocumentStaleness(store, { transactionID: "tx-1" }, io);

    await expect(
      staleness.getStaleness({ kind: "collection", collection: COLLECTION, id: "1" }, "en")
    ).resolves.toEqual([]);
  });

  it("dismiss re-bases the receipt, touching nothing a run may have just written", async () => {
    const rebaseSource = vi.fn().mockResolvedValue(undefined);
    const upsert = vi.fn();
    const store = makeStore({
      find: vi.fn().mockResolvedValue(record()),
      rebaseSource,
      upsert,
    });
    const staleness = new DocumentStaleness(
      store,
      {},
      makeIo(async () => sourceDoc)
    );

    await staleness.dismiss({ kind: "collection", collection: COLLECTION, id: "1" }, "de", "en");

    expect(rebaseSource).toHaveBeenCalledWith(
      {
        document: storedKeyOf({ kind: "collection", collection: COLLECTION, id: "1" }),
        targetLocale: "de",
      },
      {
        sourceLocale: "en",
        sourceFingerprint: fingerprintsOf(schemaMap)(
          { kind: "collection", collection: COLLECTION, id: "1" },
          sourceDoc
        ),
      }
    );
    expect(
      upsert,
      "replacing the row would undo a run that finished mid-dismissal"
    ).not.toHaveBeenCalled();
  });

  it("dismiss of a receipt from a former original re-bases it on the current original, naming it", async () => {
    const german = { id: "1", title: "Hallo" };
    const rebaseSource = vi.fn().mockResolvedValue(undefined);
    const store = makeStore({
      find: vi.fn().mockResolvedValue(record({ targetLocale: "fr", sourceLocale: "en" })),
      rebaseSource,
    });
    const io = makeIo(async ({ locale }) => (locale === "de" ? german : sourceDoc));
    const document = { kind: "collection", collection: COLLECTION, id: "1" } as const;
    const key = { document: storedKeyOf(document), targetLocale: "fr" };

    await new DocumentStaleness(store, {}, io).dismiss(document, "fr", "de");

    expect(io.readSource).toHaveBeenCalledOnce();
    expect(io.readSource).toHaveBeenCalledWith(expect.objectContaining({ locale: "de" }));
    expect(rebaseSource).toHaveBeenCalledWith(key, {
      sourceLocale: "de",
      sourceFingerprint: fingerprintsOf(schemaMap)(
        { kind: "collection", collection: COLLECTION, id: "1" },
        german
      ),
    });
  });
});
