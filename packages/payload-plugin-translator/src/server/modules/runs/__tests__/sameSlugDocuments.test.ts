import type { Payload } from "payload";
import { describe, expect, it, vi } from "vitest";

import {
  storedKeyOf,
  type DocumentAddress,
} from "../../../../core/domain/document-address/index.js";
import { admitWork } from "../../../../core/domain/runs/index.js";
import { DEFAULT_LIST_POLICY } from "../../../../core/domain/row-pairing/index.js";
import { asHash } from "../../../../core/domain/provenance/__tests__/fixtures/claims.js";
import { recordThenNotify } from "../../../features/translate-document/recordThenNotify.js";
import { authorisedByTheSave } from "../../../shared/access/authorised.js";
import { ProvenanceRecorder } from "../../provenance/ProvenanceRecorder.service.js";
import { inMemoryProvenanceStore } from "../../provenance/__tests__/fixtures/inMemoryProvenanceStore.js";
import { addressOfRun } from "../addressOfRun.js";
import { inMemoryRunRecordStore } from "./fixtures/inMemoryRunRecordStore.js";

const COLLECTION_HEADER: DocumentAddress = { kind: "collection", collection: "header", id: "1" };
const COLLECTION_HEADER_OF_THE_GLOBAL_ID: DocumentAddress = {
  kind: "collection",
  collection: "header",
  id: "global",
};
const GLOBAL_HEADER: DocumentAddress = { kind: "global", global: "header" };

const queued = async (
  store: ReturnType<typeof inMemoryRunRecordStore>,
  handle: string,
  document: DocumentAddress
) => {
  const report = recordThenNotify({}, () => store);
  const [work] = authorisedByTheSave(
    [
      {
        document,
        sourceLng: "en",
        targetLng: "de",
        lists: DEFAULT_LIST_POLICY,
        publishOnTranslation: false,
      },
    ],
    null
  );
  const payload = { logger: { error: vi.fn() } } as unknown as Payload;
  await report(payload, { handle, targetLng: "de" }, { state: "queued", work });
};

describe("run records of a collection and a global that share a slug", () => {
  it("keeps one row per document, and the collection row as it always was", async () => {
    const store = inMemoryRunRecordStore();
    await queued(store, "run-a", COLLECTION_HEADER);
    await queued(store, "run-b", GLOBAL_HEADER);

    const collectionRows = await store.findByDocument(storedKeyOf(COLLECTION_HEADER));
    const globalRows = await store.findByDocument(storedKeyOf(GLOBAL_HEADER));

    expect(collectionRows.map((row) => row.handle)).toEqual(["run-a"]);
    expect(collectionRows[0]).toMatchObject({ collectionSlug: "header", collectionId: "1" });
    expect(globalRows.map((row) => row.handle)).toEqual(["run-b"]);
    expect(globalRows[0]).toMatchObject({
      collectionSlug: "global:header",
      collectionId: "global",
    });
  });

  it("does not take a collection document called global for the global", async () => {
    const store = inMemoryRunRecordStore();
    await queued(store, "run-a", COLLECTION_HEADER_OF_THE_GLOBAL_ID);
    await queued(store, "run-b", GLOBAL_HEADER);

    const rows = await store.findByDocument(storedKeyOf(GLOBAL_HEADER));

    expect(rows.map((row) => row.handle)).toEqual(["run-b"]);
  });

  it("reads each row back as the document it was written for", async () => {
    const store = inMemoryRunRecordStore();
    await queued(store, "run-a", COLLECTION_HEADER);
    await queued(store, "run-b", GLOBAL_HEADER);

    expect(store.rows.map(addressOfRun)).toEqual([COLLECTION_HEADER, GLOBAL_HEADER]);
  });

  it("finds a collection's live runs without the global's", async () => {
    const store = inMemoryRunRecordStore();
    await queued(store, "run-a", COLLECTION_HEADER);
    await queued(store, "run-b", GLOBAL_HEADER);

    const live = await store.findLiveForDocuments("header", ["1"]);

    expect(live.map((row) => row.handle)).toEqual(["run-a"]);
  });

  it("lets a run start on the collection document while the global is in flight", async () => {
    const store = inMemoryRunRecordStore();
    await queued(store, "run-b", GLOBAL_HEADER);
    const inFlight = (await store.findByDocument(storedKeyOf(GLOBAL_HEADER))).map((row) => ({
      document: addressOfRun(row),
    }));
    const [work] = authorisedByTheSave(
      [
        {
          document: COLLECTION_HEADER,
          sourceLng: "en",
          targetLng: "de",
          lists: DEFAULT_LIST_POLICY,
          publishOnTranslation: false,
        },
      ],
      null
    );

    const { admitted, busyDocuments } = admitWork({ work: [work], inFlight });

    expect(admitted).toHaveLength(1);
    expect(busyDocuments).toEqual([]);
  });

  it("deletes a collection document's rows and leaves the global's", async () => {
    const store = inMemoryRunRecordStore();
    await queued(store, "run-a", COLLECTION_HEADER);
    await queued(store, "run-b", GLOBAL_HEADER);

    await store.deleteByDocument(storedKeyOf(COLLECTION_HEADER));

    expect(store.rows.map((row) => row.handle)).toEqual(["run-b"]);
  });
});

describe("provenance receipts of a collection and a global that share a slug", () => {
  const recorded = async (
    store: ReturnType<typeof inMemoryProvenanceStore>,
    document: DocumentAddress
  ) => {
    const recorder = new ProvenanceRecorder(
      store,
      {},
      { logger: { error: vi.fn() }, fingerprintOf: () => null }
    );
    await recorder.record(
      { document: storedKeyOf(document), targetLocale: "de", sourceLocale: "en" },
      { title: asHash("a") },
      []
    );
  };

  it("keeps a receipt for each, under the key the codec gives", async () => {
    const store = inMemoryProvenanceStore();
    await recorded(store, COLLECTION_HEADER);
    await recorded(store, GLOBAL_HEADER);

    const collectionReceipts = await store.findByDocument(storedKeyOf(COLLECTION_HEADER));
    const globalReceipts = await store.findByDocument(storedKeyOf(GLOBAL_HEADER));

    expect(collectionReceipts).toHaveLength(1);
    expect(collectionReceipts[0]).toMatchObject({ collectionSlug: "header", documentId: "1" });
    expect(globalReceipts).toHaveLength(1);
    expect(globalReceipts[0]).toMatchObject({
      collectionSlug: "global:header",
      documentId: "global",
    });
  });

  it("deletes a collection document's receipts and leaves the global's", async () => {
    const store = inMemoryProvenanceStore();
    await recorded(store, COLLECTION_HEADER);
    await recorded(store, GLOBAL_HEADER);

    await store.deleteByDocument(storedKeyOf(COLLECTION_HEADER));

    expect(store.receipts.map((one) => one.collectionSlug)).toEqual(["global:header"]);
  });
});
