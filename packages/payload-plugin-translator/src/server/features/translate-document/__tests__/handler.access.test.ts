import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Payload, CollectionSlug } from "payload";

import { translateDocument } from "../translateDocument.js";
import type { TranslateDocumentDeps, TranslateDocumentInput } from "../TranslateDocument.types.js";
import type { TranslationProvider } from "../../../../core/domain/translation-providers/index.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import {
  nothingSent,
  pipelineResult,
} from "../../../../core/translation-pipeline/__tests__/fixtures/pipelineResult.js";
import { asRequester } from "../../../shared/payload/RequestScope.shapes.js";
import { DEFAULT_LIST_POLICY } from "../../../../core/domain/row-pairing/index.js";

vi.mock("../../../../core/translation-pipeline/index.js", () => ({
  translateContent: vi.fn(),
}));

const pipeline = async () =>
  (await import("../../../../core/translation-pipeline/index.js")).translateContent as ReturnType<
    typeof vi.fn
  >;

vi.mock("../../../shared/access/permission.js", () => ({
  rebuildRequester: vi.fn().mockResolvedValue(null),
  checkTranslationPermission: vi.fn(),
  mayWrite: vi.fn().mockResolvedValue(true),
}));

const permission = async () =>
  (await import("../../../shared/access/permission.js")).checkTranslationPermission as ReturnType<
    typeof vi.fn
  >;

const rebuilt = async () =>
  (await import("../../../shared/access/permission.js")).rebuildRequester as ReturnType<
    typeof vi.fn
  >;

const ANNA = { id: "anna", collection: "users" };

describe("translateDocument — it asks before it writes", () => {
  let deps: TranslateDocumentDeps;
  let payload: Payload;
  let provider: TranslationProvider;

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

  beforeEach(async () => {
    vi.clearAllMocks();
    (await pipeline()).mockResolvedValue(pipelineResult({ title: "Titel", body: "Text" }));
    provider = { translate: vi.fn().mockResolvedValue({}) };
    const schemaMap = new Map([
      ["posts" as CollectionSlug, [{ name: "title", type: "text", localized: true }]],
    ]) as CollectionSchemaMap;

    payload = {
      findByID: vi.fn().mockResolvedValue({ id: "doc-123", title: "Test" }),
      update: vi.fn().mockResolvedValue({}),
      logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
      collections: { posts: { config: { versions: { drafts: true } } } },
    } as unknown as Payload;

    deps = { translationProvider: provider, schemaMap };
    (await permission()).mockResolvedValue(true);
  });

  // Asking first is the whole design. Writing and catching would let Payload's `killTransaction` roll
  // back whatever transaction the request carries — on the inline path, the editor's own save.
  it("does not write when the permission check refuses", async () => {
    (await permission()).mockResolvedValue(false);

    await translateDocument(deps, payload, input(), {}).catch(() => undefined);

    expect(payload.update).not.toHaveBeenCalled();
  });

  it("fails with a reason a reader can act on, not a bare failure", async () => {
    (await permission()).mockResolvedValue(false);

    const error = await translateDocument(deps, payload, input(), {}).catch((e: Error) => e);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/permission|not allowed|access/iu);
  });

  it("writes when the permission check allows", async () => {
    await translateDocument(deps, payload, input(), {});

    expect(payload.update).toHaveBeenCalled();
  });

  it("asks about the document it is about to write, with the caller's identity", async () => {
    await translateDocument(deps, payload, input(), { requester: asRequester("anna", "users") });

    expect(await permission()).toHaveBeenCalledWith(
      expect.objectContaining({
        document: { kind: "collection", collection: "posts", id: "doc-123" },
        scope: expect.objectContaining({ requester: asRequester("anna", "users") }),
      })
    );
  });

  it("re-asks before the write with the same requester, not with nobody", async () => {
    const { mayWrite } = await import("../../../shared/access/permission.js");
    (await rebuilt()).mockResolvedValue(ANNA);

    await translateDocument(deps, payload, input(), { requester: asRequester("anna", "users") });

    expect(
      mayWrite,
      "handing this check `null` skips it silently — the write would go unchecked"
    ).toHaveBeenCalledWith(expect.objectContaining({ user: ANNA }));
  });

  // The publish is the one write that still happens when the pipeline produced nothing to save, so
  // it is worth pinning that it does — and that a collection-level refusal stops it, which is the
  // only thing that can.
  it("still publishes a locale the pipeline left alone", async () => {
    (await pipeline()).mockResolvedValue(nothingSent);

    await translateDocument(deps, payload, input({ publishOnTranslation: true }), {});

    const [args] = (payload.update as ReturnType<typeof vi.fn>).mock.calls[0] as [
      { data: Record<string, unknown> },
    ];
    expect(args.data).toHaveProperty("_status");
  });

  it("does not publish when the collection refuses the update", async () => {
    (await pipeline()).mockResolvedValue(nothingSent);
    (await permission()).mockResolvedValue(false);

    await translateDocument(deps, payload, input({ publishOnTranslation: true }), {}).catch(
      () => undefined
    );

    expect(payload.update).not.toHaveBeenCalled();
  });
});
