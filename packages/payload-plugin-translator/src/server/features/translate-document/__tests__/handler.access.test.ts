import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Payload, CollectionSlug } from "payload";

import { TranslateDocumentHandler } from "../handler.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import type { TranslateDocumentInput } from "../model.js";
import type { TranslatorAccess } from "../../../shared/access/index.js";
import type { ProvenanceServiceFactory } from "../../../modules/provenance/index.js";
import { asRequester } from "../../../shared/payload/RequestScope.shapes.js";
import { RequesterMissing } from "../RequesterMissing.js";
import { TranslationRefused } from "../TranslationRefused.js";

const { translateContent, readSource, callerUpdate, ACTING, rebuildRequester, mayWrite } =
  vi.hoisted(() => {
    const callerUpdate = vi.fn();
    const ACTING = {
      user: { id: "anna" },
      req: vi.fn(),
      caller: vi.fn(async () => ({ update: callerUpdate })),
    };
    return {
      translateContent: vi.fn(),
      readSource: vi.fn(),
      callerUpdate,
      ACTING,
      rebuildRequester: vi.fn(),
      mayWrite: vi.fn(),
    };
  });

vi.mock("../../../../core/translation-pipeline/index.js", () => ({ translateContent }));
vi.mock("../../../shared/payload/sourceDocument.js", () => ({ fetchSourceDocument: readSource }));
vi.mock("../translationPermission.js", () => ({ rebuildRequester, mayWrite }));

const ACCESS = { translate: vi.fn(), publish: vi.fn() } as unknown as TranslatorAccess;
const ANNA = { requester: asRequester("anna", "users"), transactionID: "tx-42" };

describe("TranslateDocumentHandler - it acts only as the user who asked", () => {
  let payload: Payload;
  let handler: TranslateDocumentHandler;

  const input = (over: Partial<TranslateDocumentInput> = {}): TranslateDocumentInput => ({
    collection: "posts" as CollectionSlug,
    collectionId: "doc-123",
    sourceLng: "en",
    targetLng: "de",
    strategy: "overwrite",
    publishOnTranslation: false,
    ...over,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    translateContent.mockResolvedValue({
      translatedData: { title: "Titel" },
      translatedPaths: ["title"],
    });
    readSource.mockResolvedValue({ id: "doc-123", title: "Test" });
    callerUpdate.mockResolvedValue({});
    rebuildRequester.mockResolvedValue(ACTING);
    mayWrite.mockResolvedValue(true);
    payload = {
      logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
      collections: { posts: { config: { versions: { drafts: true } } } },
    } as unknown as Payload;
    handler = new TranslateDocumentHandler(
      ACCESS,
      { translate: vi.fn() },
      new Map([
        ["posts" as CollectionSlug, [{ name: "title", type: "text", localized: true }]],
      ]) as CollectionSchemaMap
    );
  });

  it("re-checks the stored requester's rights, publish included when it publishes", async () => {
    await handler.handle(payload, input({ publishOnTranslation: true }), ANNA);

    expect(rebuildRequester).toHaveBeenCalledWith(payload, ANNA, ACCESS, true);
  });

  it("reads nothing, pays nothing and writes nothing when the requester cannot be re-established", async () => {
    rebuildRequester.mockRejectedValue(new RequesterMissing(null, null));

    await expect(handler.handle(payload, input(), {})).rejects.toBeInstanceOf(RequesterMissing);

    expect(readSource).not.toHaveBeenCalled();
    expect(translateContent).not.toHaveBeenCalled();
    expect(callerUpdate).not.toHaveBeenCalled();
  });

  it("never calls the translation pipeline when the write would be refused", async () => {
    mayWrite.mockResolvedValue(false);

    await expect(handler.handle(payload, input(), ANNA)).rejects.toBeInstanceOf(TranslationRefused);

    expect(translateContent).not.toHaveBeenCalled();
    expect(callerUpdate).not.toHaveBeenCalled();
  });

  it("asks before it translates, and again with exactly what it writes", async () => {
    const order: string[] = [];
    mayWrite.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
      order.push(`ask:${String(data.title)}`);
      return true;
    });
    translateContent.mockImplementation(async () => {
      order.push("translate");
      return { translatedData: { title: "Titel" }, translatedPaths: ["title"] };
    });

    await handler.handle(payload, input(), ANNA);

    expect(order).toEqual(["ask:Test", "translate", "ask:Titel"]);
    expect(mayWrite).toHaveBeenCalledWith(
      expect.objectContaining({ acting: ACTING, collection: "posts", id: "doc-123", locale: "de" })
    );
  });

  it("writes through the requester's own caller", async () => {
    await handler.handle(payload, input(), ANNA);

    expect(ACTING.caller).toHaveBeenCalledWith("de");
    expect(callerUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "posts", id: "doc-123", locale: "de" })
    );
  });

  it("still publishes a locale the pipeline left alone", async () => {
    translateContent.mockResolvedValue(null);

    await handler.handle(payload, input({ publishOnTranslation: true }), ANNA);

    expect(callerUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ data: { _status: "published" }, publishSpecificLocale: "de" })
    );
  });

  it("does not publish when the requester may not set the status", async () => {
    translateContent.mockResolvedValue(null);
    mayWrite.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => !("_status" in data)
    );

    await expect(
      handler.handle(payload, input({ publishOnTranslation: true }), ANNA)
    ).rejects.toBeInstanceOf(TranslationRefused);

    expect(callerUpdate).not.toHaveBeenCalled();
  });

  it("builds the provenance service on the caller's transaction, so the receipt rolls back with the translation", async () => {
    const serviceFactory = vi.fn().mockReturnValue({
      captureFingerprint: vi.fn().mockReturnValue({ title: "fp" }),
      lastTranslatedFrom: vi.fn().mockResolvedValue(null),
      record: vi.fn(),
    });
    const withProvenance = new TranslateDocumentHandler(
      ACCESS,
      { translate: vi.fn() },
      new Map([
        ["posts" as CollectionSlug, [{ name: "title", type: "text", localized: true }]],
      ]) as CollectionSchemaMap,
      serviceFactory as unknown as ProvenanceServiceFactory
    );

    await withProvenance.handle(payload, input(), ANNA);

    expect(serviceFactory).toHaveBeenCalledWith(payload, ANNA);
  });
});
