import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Payload, CollectionSlug } from "payload";

import { translateDocument } from "../translateDocument.js";
import type { TranslateDocumentDeps, TranslateDocumentInput } from "../TranslateDocument.types.js";
import type { TranslationProvider } from "../../../../core/domain/translation-providers/index.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import { pipelineResult } from "../../../../core/translation-pipeline/__tests__/fixtures/pipelineResult.js";
import { DEFAULT_LIST_POLICY } from "../../../../core/domain/row-pairing/index.js";

vi.mock("../../../../core/translation-pipeline/index.js", async () => {
  const fixture =
    await import("../../../../core/translation-pipeline/__tests__/fixtures/pipelineResult.js");
  return {
    translateContent: vi.fn().mockResolvedValue(fixture.pipelineResult({ title: "Titel" })),
  };
});

vi.mock("../../../shared/access/permission.js", () => ({
  rebuildRequester: vi.fn().mockResolvedValue(null),
  checkTranslationPermission: vi.fn(),
  mayWrite: vi.fn().mockResolvedValue(true),
}));

const mocks = async () => ({
  translate: (await import("../../../../core/translation-pipeline/index.js"))
    .translateContent as ReturnType<typeof vi.fn>,
  permission: (await import("../../../shared/access/permission.js"))
    .checkTranslationPermission as ReturnType<typeof vi.fn>,
});

// Payload decides retries from the job's attempt count; there is no per-error "final" flag. So the
// answer to "three retries against a rule that will not change" is not to suppress the retries but to
// ask before paying: a refusal then costs three cheap checks instead of three translations.
describe("translateDocument — a refusal costs nothing at the provider", () => {
  let deps: TranslateDocumentDeps;
  let payload: Payload;

  const input = (): TranslateDocumentInput => ({
    lists: DEFAULT_LIST_POLICY,
    document: { kind: "collection", collection: "posts", id: "doc-123" },
    sourceLng: "en",
    targetLng: "de",
    publishOnTranslation: false,
    stillAskedToPublish: async () => true,
    previousAttempts: 0,
  });

  beforeEach(async () => {
    vi.clearAllMocks();
    const provider: TranslationProvider = { translate: vi.fn().mockResolvedValue({}) };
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
    const { translate } = await mocks();
    translate.mockResolvedValue(pipelineResult({ title: "Titel" }));
  });

  it("never calls the translation pipeline when the write is refused", async () => {
    const { translate, permission } = await mocks();
    permission.mockResolvedValue(false);

    await translateDocument(deps, payload, input(), {}).catch(() => undefined);

    expect(translate).not.toHaveBeenCalled();
  });

  it("still calls it when the write is allowed", async () => {
    const { translate, permission } = await mocks();
    permission.mockResolvedValue(true);

    await translateDocument(deps, payload, input(), {});

    expect(translate).toHaveBeenCalled();
  });

  it("asks before it translates, not after", async () => {
    const order: string[] = [];
    const { translate, permission } = await mocks();
    permission.mockImplementation(async () => {
      order.push("ask");
      return true;
    });
    translate.mockImplementation(async () => {
      order.push("translate");
      return pipelineResult({ title: "Titel" });
    });

    await translateDocument(deps, payload, input(), {});

    expect(order).toEqual(["ask", "translate"]);
  });
});
