import { storedKeyOf } from "../../../../core/domain/document-address/index.js";
import { asHash } from "../../../../core/domain/provenance/__tests__/fixtures/claims.js";
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Field, Payload, PayloadRequest } from "payload";

import type {
  ProvenanceReceipt,
  ProvenanceStore,
} from "../../../../core/domain/provenance/index.js";
import { DocumentStaleness, documentStalenessIo } from "../../../modules/provenance/index.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";

import { GetDocumentStalenessHandler } from "../getDocumentStaleness.handler.js";
import { DismissStalenessHandler } from "../dismissStaleness.handler.js";
import type { StalenessConfig } from "../model.js";
import { NOT_FOUND } from "../../../shared/http/readRefusals.js";
import { storeDouble } from "../../../../core/domain/provenance/__tests__/fixtures/provenanceStore.js";
import { fingerprintsOf } from "../../../modules/provenance/__tests__/fixtures/fingerprinter.js";

const COLLECTION = "posts";
const schema: Field[] = [{ name: "title", type: "text", localized: true }];
const sourceDoc = { id: "1", title: "Hello" };
const schemaMap = new Map([[COLLECTION, schema]]) as CollectionSchemaMap;
const hashesOf = fingerprintsOf(schemaMap);
const recordedFields = hashesOf({ kind: "collection", collection: COLLECTION, id: "1" }, sourceDoc);
const recordedFingerprint = recordedFields;

function makeRecord(overrides: Partial<ProvenanceReceipt> = {}): ProvenanceReceipt {
  return {
    collectionSlug: COLLECTION,
    documentId: "1",
    targetLocale: "de",
    sourceLocale: "en",
    sourceFingerprint: recordedFingerprint,
    translatedAt: "2026-07-07T00:00:00.000Z",
    ...overrides,
  };
}

const makeStore = storeDouble;

let payload: Payload;
let logger: { error: ReturnType<typeof vi.fn> };

beforeEach(() => {
  logger = { error: vi.fn() };
  payload = {
    collections: {},
    findByID: vi.fn().mockResolvedValue(sourceDoc),
    logger,
    config: { localization: { defaultLocale: "en", locales: ["en", "de", "fr", "it"] } },
  } as unknown as Payload;
});

function makeConfig(store: ProvenanceStore): StalenessConfig {
  return {
    managed: { collections: new Set(["posts"]), globals: new Set<string>() },
    stalenessFactory: (p) =>
      new DocumentStaleness(store, {}, documentStalenessIo(p, fingerprintsOf(schemaMap))),
  };
}

const readReq = (over: Record<string, unknown> = {}) =>
  ({
    payload,
    routeParams: { collection_slug: COLLECTION, collection_id: "1" },
    ...over,
  }) as unknown as PayloadRequest;

const dismissReq = (body: Record<string, unknown>) =>
  ({ payload, json: async () => body }) as unknown as PayloadRequest;

async function bodyOf(res: Response): Promise<any> {
  return (await res.json()).data;
}

describe("GetDocumentStalenessHandler", () => {
  it("reports is_stale=false when the source is unchanged (write-path recompute match)", async () => {
    const store = makeStore({ findByDocument: vi.fn().mockResolvedValue([makeRecord()]) });
    const res = await new GetDocumentStalenessHandler(makeConfig(store)).handle(readReq());
    const data = await bodyOf(res);
    expect(data.locales).toEqual([
      {
        target_lng: "de",
        source_lng: "en",
        is_stale: false,
        translated_at: "2026-07-07T00:00:00.000Z",
        changed_leaves: [],
      },
    ]);
    // recompute must mirror the write path exactly: locale=sourceLocale, depth:0
    expect(payload.findByID).toHaveBeenCalledWith(
      expect.objectContaining({ collection: COLLECTION, id: "1", locale: "en", depth: 0 })
    );
  });

  it("reports is_stale=true when the source drifted", async () => {
    const store = makeStore({
      findByDocument: vi
        .fn()
        .mockResolvedValue([makeRecord({ sourceFingerprint: { title: asHash("fa0d") } })]),
    });
    const res = await new GetDocumentStalenessHandler(makeConfig(store)).handle(readReq());
    expect((await bodyOf(res)).locales[0].is_stale).toBe(true);
  });

  it("omits locales with no provenance record (absent, not stale)", async () => {
    const store = makeStore({ findByDocument: vi.fn().mockResolvedValue([]) });
    const res = await new GetDocumentStalenessHandler(makeConfig(store)).handle(readReq());
    expect((await bodyOf(res)).locales).toEqual([]);
  });

  it("degrades to empty and logs when the store throws (e.g. missing table)", async () => {
    const store = makeStore({
      findByDocument: vi.fn().mockRejectedValue(new Error("relation does not exist")),
    });
    const res = await new GetDocumentStalenessHandler(makeConfig(store)).handle(readReq());
    expect(res.status).toBe(200);
    expect((await bodyOf(res)).locales).toEqual([]);
    expect(logger.error).toHaveBeenCalled();
  });

  it("fetches the current original once for the read check and once for all target locales", async () => {
    const store = makeStore({
      findByDocument: vi.fn().mockResolvedValue([makeRecord(), makeRecord({ targetLocale: "fr" })]),
    });
    await new GetDocumentStalenessHandler(makeConfig(store)).handle(readReq());
    expect(payload.findByID).toHaveBeenCalledTimes(2);
  });

  it("current original: judges a receipt from a former original against it, naming the receipt's locale", async () => {
    const store = makeStore({
      findByDocument: vi
        .fn()
        .mockResolvedValue([makeRecord(), makeRecord({ targetLocale: "it", sourceLocale: "fr" })]),
    });
    (payload.findByID as ReturnType<typeof vi.fn>).mockImplementation(
      ({ locale }: { locale: string }) =>
        Promise.resolve(locale === "en" ? sourceDoc : { id: "1", title: "Bonjour" })
    );
    const res = await new GetDocumentStalenessHandler(makeConfig(store)).handle(readReq());
    expect((await bodyOf(res)).locales).toEqual([
      expect.objectContaining({ target_lng: "de", source_lng: "en", is_stale: false }),
      expect.objectContaining({ target_lng: "it", source_lng: "fr", is_stale: false }),
    ]);
    expect(payload.findByID).toHaveBeenCalledTimes(2);
  });

  it("no longer configured: reports a receipt naming a removed locale without reading it", async () => {
    const store = makeStore({
      findByDocument: vi.fn().mockResolvedValue([makeRecord({ sourceLocale: "xx" })]),
    });
    const res = await new GetDocumentStalenessHandler(makeConfig(store)).handle(readReq());
    expect(res.status).toBe(200);
    expect((await bodyOf(res)).locales).toEqual([
      expect.objectContaining({ target_lng: "de", source_lng: "xx", is_stale: false }),
    ]);
    expect(payload.findByID).not.toHaveBeenCalledWith(expect.objectContaining({ locale: "xx" }));
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("without localization answers as before: an empty list, nothing read", async () => {
    const store = makeStore({ findByDocument: vi.fn().mockResolvedValue([makeRecord()]) });
    const config = makeConfig(store);
    const stalenessFactory = vi.fn(config.stalenessFactory);
    payload.config.localization = false;
    const res = await new GetDocumentStalenessHandler({ ...config, stalenessFactory }).handle(
      readReq()
    );
    expect(res.status).toBe(200);
    expect((await bodyOf(res)).locales).toEqual([]);
    expect(stalenessFactory).not.toHaveBeenCalled();
    expect(store.findByDocument).not.toHaveBeenCalled();
    expect(payload.findByID).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("rejects a collection that is not managed", async () => {
    const req = readReq({ routeParams: { collection_slug: "other", collection_id: "1" } });
    const res = await new GetDocumentStalenessHandler(makeConfig(makeStore())).handle(req);
    expect(res.status).toBe(400);
  });
});

describe("DismissStalenessHandler", () => {
  const body = { collection_slug: COLLECTION, collection_id: "1", target_lng: "de" };

  it("dismiss re-bases the receipt on the current original as it stands", async () => {
    const rebaseSource = vi.fn().mockResolvedValue(undefined);
    const drifted = makeRecord({
      sourceFingerprint: hashesOf(
        { kind: "collection", collection: COLLECTION, id: "1" },
        { title: "Gone" }
      ),
    });
    const store = makeStore({
      find: vi.fn().mockResolvedValue(drifted),
      rebaseSource,
    });
    const res = await new DismissStalenessHandler(makeConfig(store)).handle(dismissReq(body));
    expect(res.status).toBe(200);
    expect(rebaseSource).toHaveBeenCalledWith(
      {
        document: storedKeyOf({ kind: "collection", collection: COLLECTION, id: "1" }),
        targetLocale: "de",
      },
      { sourceLocale: "en", sourceFingerprint: recordedFingerprint }
    );
  });

  it("dismiss of a receipt from a former original answers 200 and names the current original", async () => {
    const rebaseSource = vi.fn().mockResolvedValue(undefined);
    const store = makeStore({
      find: vi.fn().mockResolvedValue(makeRecord({ sourceLocale: "fr" })),
      rebaseSource,
    });
    const res = await new DismissStalenessHandler(makeConfig(store)).handle(dismissReq(body));
    expect(res.status).toBe(200);
    expect(payload.findByID).toHaveBeenCalledOnce();
    expect(payload.findByID).toHaveBeenCalledWith(expect.objectContaining({ locale: "en" }));
    expect(rebaseSource).toHaveBeenCalledWith(
      {
        document: storedKeyOf({ kind: "collection", collection: COLLECTION, id: "1" }),
        targetLocale: "de",
      },
      { sourceLocale: "en", sourceFingerprint: recordedFingerprint }
    );
  });

  it("no longer configured: dismiss of a receipt naming a removed locale re-bases it without reading it", async () => {
    const rebaseSource = vi.fn().mockResolvedValue(undefined);
    const store = makeStore({
      find: vi.fn().mockResolvedValue(makeRecord({ sourceLocale: "xx" })),
      rebaseSource,
    });
    const res = await new DismissStalenessHandler(makeConfig(store)).handle(dismissReq(body));
    expect(res.status).toBe(200);
    expect(payload.findByID).not.toHaveBeenCalledWith(expect.objectContaining({ locale: "xx" }));
    expect(rebaseSource).toHaveBeenCalledWith(
      {
        document: storedKeyOf({ kind: "collection", collection: COLLECTION, id: "1" }),
        targetLocale: "de",
      },
      { sourceLocale: "en", sourceFingerprint: recordedFingerprint }
    );
  });

  it("dismiss is a no-op when the locale has no record", async () => {
    const rebaseSource = vi.fn();
    const store = makeStore({ find: vi.fn().mockResolvedValue(null), rebaseSource });
    const res = await new DismissStalenessHandler(makeConfig(store)).handle(dismissReq(body));
    expect(res.status).toBe(200);
    expect(rebaseSource).not.toHaveBeenCalled();
  });

  it("answers 404, and writes nothing, when the source cannot be read", async () => {
    const rebaseSource = vi.fn();
    const store = makeStore({
      find: vi.fn().mockResolvedValue(makeRecord()),
      rebaseSource,
    });
    (payload.findByID as ReturnType<typeof vi.fn>).mockResolvedValue(null);

    const res = await new DismissStalenessHandler(makeConfig(store)).handle(dismissReq(body));

    expect(res.status).toBe(404);
    expect((await res.json()).message).toBe(NOT_FOUND);
    expect(rebaseSource).not.toHaveBeenCalled();
  });

  it("rejects an invalid body", async () => {
    const store = makeStore();
    const res = await new DismissStalenessHandler(makeConfig(store)).handle(
      dismissReq({ collection_slug: COLLECTION })
    );
    expect(res.status).toBe(400);
  });

  it("rejects a collection that is not managed", async () => {
    const res = await new DismissStalenessHandler(makeConfig(makeStore())).handle(
      dismissReq({ ...body, collection_slug: "other" })
    );
    expect(res.status).toBe(400);
  });
});

describe("the read of the document the staleness answer rests on", () => {
  it("answers an empty list and a log line when that read throws, never 500", async () => {
    (payload.findByID as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("db down"));
    const handler = new GetDocumentStalenessHandler(makeConfig(makeStore()));

    const response = await handler.handle(readReq());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { locales: [] } });
    expect(logger.error).toHaveBeenCalled();
  });
});
