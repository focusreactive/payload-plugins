import { describe, expect, it, vi } from "vitest";
import type { Field } from "payload";

import type { DocumentAddress } from "../../../../core/domain/document-address/index.js";
import { storedKeyOf } from "../../../../core/domain/document-address/index.js";
import type { ProvenanceReceipt } from "../../../../core/domain/provenance/index.js";
import { storeDouble } from "../../../../core/domain/provenance/__tests__/fixtures/provenanceStore.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";

import { DocumentStaleness } from "../DocumentStaleness.service.js";
import { ProvenanceRecorder } from "../ProvenanceRecorder.service.js";
import { fingerprintsOf } from "./fixtures/fingerprinter.js";

const GLOBAL: DocumentAddress = { kind: "global", global: "pages" };
const COLLECTION: DocumentAddress = { kind: "collection", collection: "pages", id: "1" };

const schema: Field[] = [{ name: "tagline", type: "text", localized: true }];
const schemaMap = new Map([
  [storedKeyOf(GLOBAL).slug, schema],
  ["pages", [{ name: "title", type: "text", localized: true }] as Field[]],
]) as unknown as CollectionSchemaMap;

const fingerprintOf = fingerprintsOf(schemaMap);

const receiptFor = (
  document: DocumentAddress,
  claimed: Record<string, unknown>
): ProvenanceReceipt => {
  const key = storedKeyOf(document);
  return {
    collectionSlug: key.slug,
    documentId: key.id,
    targetLocale: "de",
    sourceLocale: "en",
    sourceFingerprint: claimed as never,
    translatedAt: "2026-12-01T00:00:00.000Z",
  };
};

const stalenessOf = (receipts: ProvenanceReceipt[], read: () => Record<string, unknown> | null) => {
  const store = storeDouble({ findByDocument: vi.fn().mockResolvedValue(receipts) });
  const readSource = vi.fn(async () => read());
  const service = new DocumentStaleness(
    store,
    {},
    { logger: { error: vi.fn() }, readSource, fingerprintOf }
  );
  return { service, store, readSource };
};

describe("the staleness of a global", () => {
  it("is measured against the global as it reads now, by the key the receipts are stored under", async () => {
    const recorder = new ProvenanceRecorder(
      storeDouble(),
      {},
      { logger: { error: vi.fn() }, fingerprintOf }
    );
    const claimed = recorder.captureFingerprint(GLOBAL, { tagline: "Hello" });
    const { service, store, readSource } = stalenessOf([receiptFor(GLOBAL, claimed!)], () => ({
      tagline: "Hello",
    }));

    const [unchanged] = await service.getStaleness(GLOBAL, "en");

    expect(unchanged?.isStale).toBe(false);
    expect(store.findByDocument).toHaveBeenCalledWith(storedKeyOf(GLOBAL));
    expect(readSource).toHaveBeenCalledWith(
      expect.objectContaining({ document: GLOBAL, locale: "en" })
    );
  });

  it("reports a changed global stale", async () => {
    const recorder = new ProvenanceRecorder(
      storeDouble(),
      {},
      { logger: { error: vi.fn() }, fingerprintOf }
    );
    const claimed = recorder.captureFingerprint(GLOBAL, { tagline: "Hello" });
    const { service } = stalenessOf([receiptFor(GLOBAL, claimed!)], () => ({ tagline: "Changed" }));

    const [drifted] = await service.getStaleness(GLOBAL, "en");

    expect(drifted?.isStale).toBe(true);
  });

  it("does not take a collection of the same slug for the global", async () => {
    const store = storeDouble({ findByDocument: vi.fn().mockResolvedValue([]) });
    const service = new DocumentStaleness(
      store,
      {},
      {
        logger: { error: vi.fn() },
        readSource: vi.fn(),
        fingerprintOf,
      }
    );

    await service.getStaleness(COLLECTION, "en");
    await service.getStaleness(GLOBAL, "en");

    expect(store.findByDocument).toHaveBeenNthCalledWith(1, storedKeyOf(COLLECTION));
    expect(store.findByDocument).toHaveBeenNthCalledWith(2, storedKeyOf(GLOBAL));
    expect(storedKeyOf(COLLECTION)).not.toEqual(storedKeyOf(GLOBAL));
  });

  it("rebases the receipt of a global when the person keeps the current translation", async () => {
    const claimed = { tagline: "ace" };
    const store = storeDouble({
      find: vi.fn().mockResolvedValue(receiptFor(GLOBAL, claimed)),
      rebaseSource: vi.fn().mockResolvedValue(undefined),
    });
    const service = new DocumentStaleness(
      store,
      {},
      {
        logger: { error: vi.fn() },
        readSource: vi.fn(async () => ({ tagline: "Changed" })),
        fingerprintOf,
      }
    );

    expect(await service.dismiss(GLOBAL, "de", "en")).toBe("kept");
    expect(store.find).toHaveBeenCalledWith({ document: storedKeyOf(GLOBAL), targetLocale: "de" });
    expect(store.rebaseSource).toHaveBeenCalledTimes(1);
  });
});
