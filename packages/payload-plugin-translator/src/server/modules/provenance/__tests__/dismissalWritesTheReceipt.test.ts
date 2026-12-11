import type { Field, Payload } from "payload";
import { describe, expect, it, vi } from "vitest";

import type {
  ProvenanceReceipt,
  ProvenanceStore,
} from "../../../../core/domain/provenance/index.js";
import { UNANSWERED } from "../../../../core/domain/provenance/index.js";
import { asHash } from "../../../../core/domain/provenance/__tests__/fixtures/claims.js";
import type { RequestScope } from "../../../shared/payload/RequestScope.shapes.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import { driftedLeaves } from "../Provenance.criterion.js";
import { DocumentStaleness } from "../DocumentStaleness.service.js";
import { ProvenanceRecorder } from "../ProvenanceRecorder.service.js";
import { fingerprintsOf } from "./fixtures/fingerprinter.js";

const COLLECTION = "posts";
const schema: Field[] = [
  { name: "title", type: "text", localized: true },
  { name: "body", type: "text", localized: true },
  { name: "subtitle", type: "text", localized: true },
];
const schemaMap = new Map([[COLLECTION, schema]]) as CollectionSchemaMap;

const DOCUMENT = { kind: "collection", collection: COLLECTION, id: "1" } as const;
const TRANSLATED_AT = "2026-07-15T00:00:00.000Z";

/** `swallowOrThrow` reads `transactionID` alone, so an empty scope means no transaction to lose. */
const NO_TRANSACTION: RequestScope = {};
const UNUSED_PAYLOAD = {} as Payload;

const sourceWas = { id: "1", title: "Hello", body: "World" };
const sourceNow = { id: "1", title: "Hello", body: "Moved on" };

const hashesOf = (doc: Record<string, unknown>) =>
  fingerprintsOf(schemaMap)({ kind: "collection", collection: COLLECTION, id: "1" }, doc);

const receiptFrom = (
  doc: Record<string, unknown>,
  over: Partial<ProvenanceReceipt> = {}
): ProvenanceReceipt => ({
  collectionSlug: COLLECTION,
  documentId: "1",
  targetLocale: "de",
  sourceLocale: "en",
  sourceFingerprint: hashesOf(doc),
  translatedAt: TRANSLATED_AT,
  ...over,
});

function storeHoldingOneRow(seed: ProvenanceReceipt) {
  let row = seed;
  const store: ProvenanceStore = {
    upsert: async (receipt) => {
      row = receipt;
    },
    find: async () => row,
    findByDocument: async () => [row],
    rebaseSource: async (_key, source) => {
      row = { ...row, ...source };
    },
    deleteByDocument: async () => {},
  };
  return { store, row: () => row };
}

const panelOver = (store: ProvenanceStore, source: Record<string, unknown> | null) =>
  new DocumentStaleness(store, NO_TRANSACTION, {
    logger: { error: vi.fn() },
    readSource: async () => source,
    fingerprintOf: fingerprintsOf(schemaMap),
  });

const recorderOver = (store: ProvenanceStore) =>
  new ProvenanceRecorder(store, NO_TRANSACTION, {
    logger: { error: vi.fn() },
    fingerprintOf: fingerprintsOf(schemaMap),
  });

const ask = (sourceData: Record<string, unknown>) => ({
  payload: UNUSED_PAYLOAD,
  scope: NO_TRANSACTION,
  target: {
    document: { kind: "collection", collection: COLLECTION, id: "1" } as const,
    sourceLocale: "en",
    targetLocale: "de",
  },
  sourceData,
});

const dismissedAgainst = async (
  source: Record<string, unknown> | null,
  seed: ProvenanceReceipt = receiptFrom(sourceWas)
) => {
  const kept = storeHoldingOneRow(seed);
  await panelOver(kept.store, source).dismiss(DOCUMENT, "de", "en");
  return kept;
};

describe("keeping the current translation", () => {
  it("leaves the locale reading as current, naming no moved leaves", async () => {
    const kept = await dismissedAgainst(sourceNow);

    const [locale] = await panelOver(kept.store, sourceNow).getStaleness(
      { kind: "collection", collection: COLLECTION, id: "1" },
      "en"
    );

    expect(locale?.isStale).toBe(false);
    expect(
      locale?.changedLeaves,
      "the panel and the field tree read one receipt, so they cannot disagree"
    ).toEqual([]);
  });

  it("keeps those leaves out of a run that narrows by the drift rule", async () => {
    const kept = await dismissedAgainst(sourceNow);
    const rule = driftedLeaves(() => recorderOver(kept.store));

    await expect(
      rule(ask(sourceNow)),
      "a person said this translation is fine, so a run must not overwrite it"
    ).resolves.toEqual([]);
  });

  it("leaves a leaf the receipt never answered owed, so the locale stays behind", async () => {
    const neverAnswered = receiptFrom(sourceWas, {
      sourceFingerprint: { title: asHash("1111"), body: UNANSWERED },
    });
    const bothMoved = { id: "1", title: "Hi", body: "Moved on" };

    const kept = await dismissedAgainst(bothMoved, neverAnswered);
    const [locale] = await panelOver(kept.store, bothMoved).getStaleness(
      { kind: "collection", collection: COLLECTION, id: "1" },
      "en"
    );

    expect(kept.row().sourceFingerprint).toEqual({
      title: hashesOf(bothMoved)?.title,
      body: UNANSWERED,
    });
    expect(locale?.isStale).toBe(true);
    expect(locale?.changedLeaves).toEqual(["body"]);
  });

  it("gives a leaf no run translated no record, so it still reads as new", async () => {
    const withSubtitle = { ...sourceNow, subtitle: "Added later" };

    const kept = await dismissedAgainst(withSubtitle);
    const [locale] = await panelOver(kept.store, withSubtitle).getStaleness(
      { kind: "collection", collection: COLLECTION, id: "1" },
      "en"
    );

    expect(kept.row().sourceFingerprint).not.toHaveProperty("subtitle");
    expect(locale?.isStale).toBe(true);
    expect(locale?.changedLeaves).toEqual(["subtitle"]);
  });

  it("drops a leaf the source no longer has", async () => {
    const withGone = receiptFrom(sourceNow, {
      sourceFingerprint: { ...hashesOf(sourceNow), gone: asHash("5555") },
    });

    const kept = await dismissedAgainst(sourceNow, withGone);
    const [locale] = await panelOver(kept.store, sourceNow).getStaleness(
      { kind: "collection", collection: COLLECTION, id: "1" },
      "en"
    );

    expect(kept.row().sourceFingerprint).toEqual(hashesOf(sourceNow));
    expect(locale?.isStale).toBe(false);
  });

  it("upgrades a receipt nothing could be read from", async () => {
    const digest = receiptFrom(sourceWas, { sourceFingerprint: null });

    const kept = await dismissedAgainst(sourceNow, digest);

    expect(
      kept.row().sourceFingerprint,
      "the panel can name moved leaves for this locale from now on"
    ).toEqual(hashesOf(sourceNow));
  });

  it("does not move the moment the translation was made", async () => {
    const kept = await dismissedAgainst(sourceNow);

    expect(kept.row().translatedAt).toBe(TRANSLATED_AT);
  });

  it("says the source is unavailable, and writes nothing, when this caller cannot read it", async () => {
    const seed = receiptFrom(sourceWas);
    const kept = storeHoldingOneRow(seed);

    await expect(panelOver(kept.store, null).dismiss(DOCUMENT, "de", "en")).resolves.toBe(
      "source-unavailable"
    );
    expect(kept.row()).toEqual(seed);
  });

  it("says the source is unavailable, and writes nothing, for a collection this plugin does not translate", async () => {
    const foreign = "comments";
    const seed = receiptFrom(sourceWas, { collectionSlug: foreign });
    const kept = storeHoldingOneRow(seed);

    await expect(
      panelOver(kept.store, sourceNow).dismiss({ ...DOCUMENT, collection: foreign }, "de", "en")
    ).resolves.toBe("source-unavailable");
    expect(kept.row()).toEqual(seed);
  });

  it("comes back when the source moves again", async () => {
    const kept = await dismissedAgainst(sourceNow);
    const movedTwice = { id: "1", title: "Hello", body: "Moved twice" };

    const [locale] = await panelOver(kept.store, movedTwice).getStaleness(
      { kind: "collection", collection: COLLECTION, id: "1" },
      "en"
    );

    expect(locale?.isStale).toBe(true);
    expect(locale?.changedLeaves).toEqual(["body"]);
  });
});
