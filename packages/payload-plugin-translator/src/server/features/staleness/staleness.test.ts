import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Field } from "payload";

import { computeFieldFingerprints } from "../../../core/domain/content-projection/computeFieldFingerprints.js";
import type { ProvenanceStore, ProvenanceReceipt } from "../../../core/domain/provenance/index.js";
import { ProvenanceService, provenanceIo } from "../../modules/provenance/index.js";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap.js";

import { GetDocumentStalenessHandler } from "./getDocumentStaleness.handler.js";
import { DismissStalenessHandler } from "./dismissStaleness.handler.js";
import type { DismissStalenessInput, StalenessConfig } from "./model.js";
import { guardManaging, panelArgs, respond } from "../_lib/__tests__/panelHarness.js";

const readSource = vi.hoisted(() => vi.fn());
const mayWrite = vi.hoisted(() => vi.fn());
vi.mock("../../shared/payload/sourceDocument.js", () => ({ fetchSourceDocument: readSource }));
vi.mock("../translate-document/translationPermission.js", () => ({ mayWrite }));

const COLLECTION = "posts";
const schema: Field[] = [{ name: "title", type: "text", localized: true }];
const sourceDoc = { id: "1", title: "Hello" };
const recordedFields = computeFieldFingerprints(sourceDoc, schema);
const recordedFingerprint = { kind: "fields", hashes: recordedFields } as const;

function makeRecord(overrides: Partial<ProvenanceReceipt> = {}): ProvenanceReceipt {
  return {
    collectionSlug: COLLECTION,
    documentId: "1",
    targetLocale: "de",
    sourceLocale: "en",
    sourceFingerprint: recordedFingerprint,
    translatedAt: "2026-07-07T00:00:00.000Z",
    dismissedFingerprint: null,
    ...overrides,
  };
}

function makeStore(overrides: Partial<ProvenanceStore> = {}): ProvenanceStore {
  return {
    upsert: vi.fn().mockResolvedValue(undefined),
    find: vi.fn().mockResolvedValue(null),
    findByDocument: vi.fn().mockResolvedValue([]),
    dismiss: vi.fn().mockResolvedValue(undefined),
    deleteByDocument: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

let logger: { error: ReturnType<typeof vi.fn> };
const payload = () =>
  ({ logger, config: { localization: { locales: ["en", "de"], defaultLocale: "en" } } }) as never;

beforeEach(() => {
  vi.clearAllMocks();
  logger = { error: vi.fn() };
  readSource.mockResolvedValue(sourceDoc);
  mayWrite.mockResolvedValue(true);
});

const schemaMap = new Map([["posts", schema]]) as CollectionSchemaMap;

function makeConfig(store: ProvenanceStore | null): StalenessConfig {
  return {
    guard: guardManaging("posts"),
    provenanceServiceFactory: store
      ? (p) => new ProvenanceService(store, schemaMap, {}, provenanceIo(p))
      : undefined,
  };
}

const read = (store: ProvenanceStore | null, collection_slug = COLLECTION) =>
  respond(() =>
    new GetDocumentStalenessHandler(makeConfig(store)).handle(
      panelArgs({ params: { collection_slug, collection_id: "1" }, req: { payload: payload() } })
    )
  );

const dismissWith = (store: ProvenanceStore, input: DismissStalenessInput) =>
  respond(() =>
    new DismissStalenessHandler(makeConfig(store)).handle(
      panelArgs({ input, req: { payload: payload() } })
    )
  );

describe("GetDocumentStalenessHandler", () => {
  it("reports is_stale=false when the source is unchanged (write-path recompute match)", async () => {
    const store = makeStore({ findByDocument: vi.fn().mockResolvedValue([makeRecord()]) });
    const res = await read(store);
    const data = res.body.data;
    expect(data.locales).toEqual([
      {
        target_lng: "de",
        source_lng: "en",
        is_stale: false,
        translated_at: "2026-07-07T00:00:00.000Z",
      },
    ]);
    expect(readSource).toHaveBeenCalledWith(
      expect.objectContaining({ collection: COLLECTION, id: "1", locale: "en" })
    );
  });

  it("reports is_stale=true when the source drifted", async () => {
    const store = makeStore({
      findByDocument: vi
        .fn()
        .mockResolvedValue([
          makeRecord({ sourceFingerprint: { kind: "fields", hashes: { title: "fp-old" } } }),
        ]),
    });
    const res = await read(store);
    expect(res.body.data.locales[0].is_stale).toBe(true);
  });

  it("omits locales with no provenance record (absent, not stale)", async () => {
    const store = makeStore({ findByDocument: vi.fn().mockResolvedValue([]) });
    const res = await read(store);
    expect(res.body.data.locales).toEqual([]);
  });

  it("returns empty when provenance is disabled", async () => {
    const res = await read(null);
    expect(res.body.data.locales).toEqual([]);
  });

  it("degrades to empty and logs when the store throws (e.g. missing table)", async () => {
    const store = makeStore({
      findByDocument: vi.fn().mockRejectedValue(new Error("relation does not exist")),
    });
    const res = await read(store);
    expect(res.status).toBe(200);
    expect(res.body.data.locales).toEqual([]);
    expect(logger.error).toHaveBeenCalled();
  });

  it("fetches the source once for multiple target locales sharing a source", async () => {
    const store = makeStore({
      findByDocument: vi.fn().mockResolvedValue([makeRecord(), makeRecord({ targetLocale: "fr" })]),
    });
    await read(store);
    expect(readSource).toHaveBeenCalledTimes(1);
  });

  it("skips only the locale whose source fetch fails, keeping the rest", async () => {
    const store = makeStore({
      findByDocument: vi
        .fn()
        .mockResolvedValue([makeRecord(), makeRecord({ targetLocale: "it", sourceLocale: "fr" })]),
    });
    readSource.mockImplementation(({ locale }: { locale: string }) =>
      locale === "fr"
        ? Promise.reject(new Error("locale no longer configured"))
        : Promise.resolve(sourceDoc)
    );
    const res = await read(store);
    expect(res.body.data.locales).toEqual([
      {
        target_lng: "de",
        source_lng: "en",
        is_stale: false,
        translated_at: "2026-07-07T00:00:00.000Z",
      },
    ]);
    expect(logger.error).toHaveBeenCalled();
  });

  it("rejects a collection that is not managed", async () => {
    const res = await read(makeStore(), "other");
    expect(res.status).toBe(400);
  });
});

describe("DismissStalenessHandler", () => {
  const body: DismissStalenessInput = {
    collection_slug: COLLECTION,
    collection_id: "1",
    target_lng: "de",
  };

  it("persists the current fingerprint as the dismissed fingerprint", async () => {
    const dismiss = vi.fn().mockResolvedValue(undefined);
    const store = makeStore({ find: vi.fn().mockResolvedValue(makeRecord()), dismiss });
    const res = await dismissWith(store, body);
    expect(res.status).toBe(200);
    expect(dismiss).toHaveBeenCalledWith(
      { collectionSlug: COLLECTION, documentId: "1", targetLocale: "de" },
      recordedFingerprint
    );
  });

  it("is a no-op when the locale has no record", async () => {
    const dismiss = vi.fn();
    const store = makeStore({ find: vi.fn().mockResolvedValue(null), dismiss });
    const res = await dismissWith(store, body);
    expect(res.status).toBe(200);
    expect(dismiss).not.toHaveBeenCalled();
  });

  it("rejects a collection that is not managed", async () => {
    const res = await dismissWith(makeStore(), { ...body, collection_slug: "other" });
    expect(res.status).toBe(400);
  });

  it("refuses a target locale the project does not have, and records nothing", async () => {
    const dismiss = vi.fn();
    const store = makeStore({ find: vi.fn().mockResolvedValue(makeRecord()), dismiss });

    const res = await dismissWith(store, { ...body, target_lng: "xx" });

    expect(res.status).toBe(400);
    expect(dismiss).not.toHaveBeenCalled();
  });

  it("refuses a caller who cannot edit the document in that locale, and records nothing", async () => {
    mayWrite.mockResolvedValue(false);
    const dismiss = vi.fn();
    const store = makeStore({ find: vi.fn().mockResolvedValue(makeRecord()), dismiss });

    const res = await dismissWith(store, body);

    expect(res.status).toBe(403);
    expect(mayWrite).toHaveBeenCalledWith(expect.objectContaining({ id: "1", locale: "de" }));
    expect(dismiss).not.toHaveBeenCalled();
  });
});
