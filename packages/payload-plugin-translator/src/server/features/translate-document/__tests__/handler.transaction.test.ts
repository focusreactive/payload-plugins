import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Payload, CollectionSlug } from "payload";

import { translateDocument } from "../translateDocument.js";
import type { TranslateDocumentDeps, TranslateDocumentInput } from "../TranslateDocument.types.js";
import type { TranslationProvider } from "../../../../core/domain/translation-providers/index.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import type { ProvenanceRecorderFactory } from "../../../modules/provenance/index.js";
import { provenanceInAChain } from "../../../modules/provenance/__tests__/fixtures/inAChain.js";
import { DEFAULT_LIST_POLICY } from "../../../../core/domain/row-pairing/index.js";

vi.mock("../../../../core/translation-pipeline/index.js", async () => {
  const { pipelineResult } =
    await import("../../../../core/translation-pipeline/__tests__/fixtures/pipelineResult.js");
  return { translateContent: vi.fn().mockResolvedValue(pipelineResult({ title: "Titel" })) };
});

const TX = "tx-42";

describe("translateDocument — the caller's transaction", () => {
  let deps: TranslateDocumentDeps;
  let payload: Payload;

  const input = (over: Partial<TranslateDocumentInput> = {}): TranslateDocumentInput => ({
    lists: DEFAULT_LIST_POLICY,
    document: { kind: "collection", collection: "posts", id: "doc-123" },
    sourceLng: "en",
    targetLng: "de",
    publishOnTranslation: false,
    stillAskedToPublish: async () => true,
    previousAttempts: 0,
    ...over,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    const provider: TranslationProvider = { translate: vi.fn().mockResolvedValue({}) };
    const schemaMap = new Map([
      ["posts" as CollectionSlug, [{ name: "title", type: "text", localized: true }]],
    ]) as CollectionSchemaMap;

    payload = {
      findByID: vi.fn().mockResolvedValue({ id: "doc-123", title: "Test" }),
      update: vi.fn().mockResolvedValue({}),
      logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
      collections: {
        posts: { config: { versions: { drafts: true } } },
      },
    } as unknown as Payload;

    deps = { translationProvider: provider, schemaMap };
  });

  it("joins the source read to it", async () => {
    await translateDocument(deps, payload, input(), { transactionID: TX });

    expect(payload.findByID).toHaveBeenCalledWith(
      expect.objectContaining({ locale: "en", req: { transactionID: TX } })
    );
  });

  it("joins the target read to it", async () => {
    await translateDocument(deps, payload, input(), { transactionID: TX });

    expect(payload.findByID).toHaveBeenCalledWith(
      expect.objectContaining({ locale: "de", req: { transactionID: TX } })
    );
  });

  // The write has to join it too: it targets the very document the caller has not committed yet, so
  // from outside the transaction there is nothing to update.
  it("joins the translation write to it", async () => {
    await translateDocument(deps, payload, input(), { transactionID: TX });

    expect(payload.update).toHaveBeenCalledWith(
      expect.objectContaining({ req: { transactionID: TX } })
    );
  });

  it("joins the publish write to it", async () => {
    await translateDocument(deps, payload, input({ publishOnTranslation: true }), {
      transactionID: TX,
    });

    const publishCall = (payload.update as ReturnType<typeof vi.fn>).mock.calls.find(
      ([args]) => (args as { publishSpecificLocale?: string }).publishSpecificLocale === "de"
    );
    expect(publishCall).toBeDefined();
    expect(publishCall?.[0]).toMatchObject({ req: { transactionID: TX } });
  });

  it("builds the provenance recorder on it, so the receipt rolls back with the translation", async () => {
    const recorderFactory = vi.fn().mockReturnValue({
      captureFingerprint: vi.fn().mockReturnValue({ title: "fp" }),
      lastTranslatedFrom: vi.fn().mockResolvedValue(null),
      record: vi.fn(),
    });
    const provenanceDeps: TranslateDocumentDeps = {
      translationProvider: { translate: vi.fn().mockResolvedValue({}) },
      schemaMap: new Map([
        ["posts" as CollectionSlug, [{ name: "title", type: "text", localized: true }]],
      ]) as CollectionSchemaMap,
      modules: provenanceInAChain(recorderFactory as unknown as ProvenanceRecorderFactory),
    };

    await translateDocument(provenanceDeps, payload, input(), { transactionID: TX });

    const [given, scope] = (recorderFactory as ReturnType<typeof vi.fn>).mock.calls[0] as [
      object,
      object,
    ];
    expect(scope).toEqual({ transactionID: TX });
    expect(
      Object.getPrototypeOf(given),
      "a module is handed a guarded view of the run's payload, not the payload itself"
    ).toBe(payload);
  });

  it("sends no transactionID when the caller has none", async () => {
    await translateDocument(deps, payload, input(), {});

    for (const [args] of (payload.findByID as ReturnType<typeof vi.fn>).mock.calls) {
      expect((args as { req: object }).req).toEqual({});
    }
  });
});
