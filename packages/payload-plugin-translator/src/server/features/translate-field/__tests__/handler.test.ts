import { describe, it, expect, vi, beforeEach } from "vitest";
import type { CollectionSlug, Field } from "payload";

import type { TranslationProvider } from "../../../../core/domain/translation-providers/index.js";

import { TranslateFieldHandler } from "../handler.js";
import type { FieldTranslationInput } from "../model.js";
import { MAX_FIELD_VALUE_BYTES } from "../model.js";
import { guardManaging, panelArgs, respond } from "../../_lib/__tests__/panelHarness.js";

// Isolate the handler's orchestration (read → resolve → translate → response mapping)
// from the pipeline itself.
vi.mock("../../../../core/translation-pipeline/index.js", () => ({
  translateContent: vi.fn().mockResolvedValue(null),
}));

const readSource = vi.hoisted(() => vi.fn());
const mayWrite = vi.hoisted(() => vi.fn());
vi.mock("../../../shared/payload/sourceDocument.js", () => ({ fetchSourceDocument: readSource }));
vi.mock("../../translate-document/translationPermission.js", () => ({ mayWrite }));

const f = (config: Record<string, unknown>): Field => config as unknown as Field;

// Valid from-locale request: translate `posts.title` from `en` into `de`, reading doc `p1`.
const baseBody: FieldTranslationInput = {
  collection_slug: "posts",
  field_path: "title",
  target_lng: "de",
  source_lng: "en",
  doc_id: "p1",
};

let handler: TranslateFieldHandler;
let provider: TranslationProvider;

const call = (input: FieldTranslationInput) =>
  respond(() =>
    handler.handle(
      panelArgs({
        input,
        req: {
          payload: { config: { localization: { defaultLocale: "en", locales: ["en", "de"] } } },
        } as never,
      })
    )
  );

const withDoc = (doc: unknown, overrides: Partial<FieldTranslationInput> = {}) => {
  readSource.mockResolvedValue(doc);
  return call({ ...baseBody, ...overrides });
};

beforeEach(() => {
  vi.clearAllMocks();
  mayWrite.mockResolvedValue(true);
  provider = { translate: vi.fn() };
  const schemaMap = new Map([
    [
      "posts" as CollectionSlug,
      [
        f({ name: "title", type: "text", localized: true }),
        f({ name: "count", type: "number" }),
        f({ name: "plain", type: "text" }),
        f({
          name: "secret",
          type: "text",
          localized: true,
          custom: { translateKit: { exclude: true } },
        }),
        f({
          name: "layout",
          type: "blocks",
          blocks: [
            { slug: "hero", fields: [f({ name: "headline", type: "text", localized: true })] },
          ],
        }),
        f({
          name: "locLayout",
          type: "blocks",
          localized: true,
          blocks: [
            { slug: "hero", fields: [f({ name: "headline", type: "text", localized: true })] },
          ],
        }),
        f({
          name: "locItems",
          type: "array",
          localized: true,
          fields: [f({ name: "label", type: "text", localized: true })],
        }),
      ] as Field[],
    ],
  ]);
  handler = new TranslateFieldHandler({
    schemaMap,
    translationProvider: provider,
    inlineMarks: false,
    guard: guardManaging("posts"),
  });
});

const importTranslateContent = async () =>
  (await import("../../../../core/translation-pipeline/index.js"))
    .translateContent as unknown as ReturnType<typeof vi.fn>;

describe("what the translation is told about the request", () => {
  it("names the same document the document surface would", async () => {
    const translateContent = await importTranslateContent();

    await withDoc({ id: "p1", title: "Title" });

    expect(
      translateContent.mock.calls[0]?.[0],
      "a prompt scoped to a collection must apply however the editor started the translation"
    ).toMatchObject({ document: { collection: "posts", id: "p1" } });
  });
});

describe("TranslateFieldHandler", () => {
  it("reads the source-locale value from the saved doc and translates a localized leaf", async () => {
    (await importTranslateContent()).mockResolvedValue({
      translatedData: { title: "Hallo" },
      translatedPaths: ["title"],
    });
    const res = await withDoc({ id: "p1", title: "Hello" });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ status: "translated", value: "Hallo" });
    expect(readSource).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "posts", id: "p1", locale: "en" })
    );
    expect(await importTranslateContent()).toHaveBeenCalledWith(
      expect.objectContaining({ sourceData: { title: "Hello" }, sourceLng: "en", targetLng: "de" })
    );
  });

  it("returns a 200 noop+info when there is nothing to translate", async () => {
    (await importTranslateContent()).mockResolvedValue(null);

    const res = await withDoc({ id: "p1", title: "Hello" });
    expect(res.status).toBe(200);
    const body = res.body.data;
    expect(body.status).toBe("noop");
    expect(body.notice.level).toBe("info");
    expect(body.notice.reason).toBe("nothing-translatable");
    expect(await importTranslateContent()).toHaveBeenCalledWith(
      expect.objectContaining({ sourceData: { title: "Hello" } })
    );
  });

  it("an empty source-locale value no-ops (translateContent gets undefined, returns null)", async () => {
    const translateContent = await importTranslateContent();
    (translateContent as ReturnType<typeof vi.fn>).mockResolvedValue(null);

    const res = await withDoc({ id: "p1" }); // no `title` in the source locale
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("noop");
    expect(translateContent).toHaveBeenCalledWith(
      expect.objectContaining({ sourceData: { title: undefined } })
    );
  });

  it("resolves a field inside a block via the saved doc's blockType and translates it", async () => {
    const translateContent = await importTranslateContent();
    (translateContent as ReturnType<typeof vi.fn>).mockResolvedValue({
      translatedData: { headline: "Hallo" },
      translatedPaths: ["headline"],
    });

    const res = await withDoc(
      { id: "p1", layout: [{ blockType: "hero", headline: "Hello" }] },
      { field_path: "layout.0.headline" }
    );

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ status: "translated", value: "Hallo" });
    expect(translateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        schema: [{ name: "headline", type: "text", localized: true }],
        sourceData: { headline: "Hello" },
      })
    );
  });

  it("no-ops a block path the source doc can't resolve (unknown blockType — translateContent never called)", async () => {
    const translateContent = await importTranslateContent();

    const res = await withDoc(
      { id: "p1", layout: [{ blockType: "ghost", headline: "x" }] },
      { field_path: "layout.0.headline" }
    );
    expect(res.status).toBe(200);
    const body = res.body.data;
    expect(body.status).toBe("noop");
    expect(body.notice.level).toBe("info");
    expect(body.notice.reason).toBe("block-unresolved");
    expect(translateContent).not.toHaveBeenCalled();
  });

  it("no-ops with a warning for a field inside a localized blocks field (translateContent never called)", async () => {
    const translateContent = await importTranslateContent();

    const res = await withDoc(
      { id: "p1", locLayout: [{ blockType: "hero", headline: "Hello" }] },
      { field_path: "locLayout.0.headline" }
    );
    expect(res.status).toBe(200);
    const body = res.body.data;
    expect(body.status).toBe("noop");
    expect(body.notice.level).toBe("warning");
    expect(body.notice.reason).toBe("localized-list");
    expect(translateContent).not.toHaveBeenCalled();
  });

  it("no-ops with a warning for a field inside a localized array (translateContent never called)", async () => {
    const translateContent = await importTranslateContent();
    const res = await withDoc(
      { id: "p1", locItems: [{ label: "Hello" }] },
      { field_path: "locItems.0.label" }
    );
    expect(res.status).toBe(200);
    const body = res.body.data;
    expect(body.status).toBe("noop");
    expect(body.notice.level).toBe("warning");
    expect(body.notice.reason).toBe("localized-list");
    expect(translateContent).not.toHaveBeenCalled();
  });

  it("returns a 200 noop+info for a non-translatable field (translateContent never called)", async () => {
    const translateContent = await importTranslateContent();

    const res = await withDoc({ id: "p1", count: 5 }, { field_path: "count" });
    expect(res.status).toBe(200);
    const body = res.body.data;
    expect(body.notice.level).toBe("info");
    expect(body.notice.reason).toBe("not-translatable");
    expect(translateContent).not.toHaveBeenCalled();
  });

  it("tells apart the two no-ops that share a message word for word", async () => {
    const translateContent = await importTranslateContent();

    const wrongType = await withDoc({ id: "p1", count: 5 }, { field_path: "count" });
    translateContent.mockResolvedValue(null);
    const nothingInside = await withDoc({ id: "p1", title: "Hello" });

    const a = wrongType.body.data.notice;
    const b = nothingInside.body.data.notice;

    expect(a.message).toBe(b.message);
    expect(a.reason).toBe("not-translatable");
    expect(b.reason).toBe("nothing-translatable");
  });

  it("no-ops a field excluded via withFieldTranslation({ exclude }) — provider never called (D1)", async () => {
    const translateContent = await importTranslateContent();

    const res = await withDoc({ id: "p1", secret: "Hello" }, { field_path: "secret" });
    expect(res.status).toBe(200);
    const body = res.body.data;
    expect(body.status).toBe("noop");
    expect(body.notice.level).toBe("info");
    expect(body.notice.message).toContain("excluded from translation");
    expect(body.notice.reason).toBe("excluded");
    expect(translateContent).not.toHaveBeenCalled();
  });

  it("413s when the source value is over the size cap (translateContent never called)", async () => {
    const translateContent = await importTranslateContent();

    const res = await withDoc({ id: "p1", title: "x".repeat(MAX_FIELD_VALUE_BYTES + 1) });
    expect(res.status).toBe(413);
    expect(translateContent).not.toHaveBeenCalled();
  });

  it("400s an unknown collection (before any DB read)", async () => {
    const res = await call({ ...baseBody, collection_slug: "ghosts" });
    expect(res.status).toBe(400);
    expect(readSource).not.toHaveBeenCalled();
  });

  it("400s a field path that resolves to no field (typo)", async () => {
    const res = await withDoc({ id: "p1" }, { field_path: "nope" });
    expect(res.status).toBe(400);
  });

  it("never forwards a translate strategy (field translation always overwrites)", async () => {
    const translateContent = await importTranslateContent();
    (translateContent as ReturnType<typeof vi.fn>).mockResolvedValue({
      translatedData: { title: "Hallo" },
      translatedPaths: ["title"],
    });

    await withDoc({ id: "p1", title: "Hello" });

    const arg = (translateContent as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(arg).toMatchObject({
      schema: [{ name: "title", type: "text", localized: true }],
      sourceData: { title: "Hello" },
      sourceLng: "en",
      targetLng: "de",
      translationProvider: provider,
    });
    expect(arg).not.toHaveProperty("strategy"); // not applicable to a single explicit field translate
    expect(arg).not.toHaveProperty("targetData");
  });
});

describe("what the field endpoint refuses before it pays for a translation", () => {
  it("refuses translating a locale into itself", async () => {
    const translateContent = await importTranslateContent();

    const res = await withDoc({ id: "p1", title: "Hello" }, { target_lng: "en" });

    expect(res.status).toBe(400);
    expect(translateContent).not.toHaveBeenCalled();
  });

  it("does not translate a field that is not localized", async () => {
    const translateContent = await importTranslateContent();

    const res = await withDoc({ id: "p1", plain: "Hello" }, { field_path: "plain" });

    expect(res.body.data.status).toBe("noop");
    expect(translateContent).not.toHaveBeenCalled();
  });

  it("refuses a caller who cannot edit the document in the target locale", async () => {
    const translateContent = await importTranslateContent();
    mayWrite.mockResolvedValue(false);

    const res = await withDoc({ id: "p1", title: "Hello" });

    expect(res.status).toBe(403);
    expect(mayWrite).toHaveBeenCalledWith(expect.objectContaining({ locale: "de", id: "p1" }));
    expect(translateContent).not.toHaveBeenCalled();
  });

  it("answers not found for a document the caller cannot read", async () => {
    const res = await withDoc(null);

    expect(res.status).toBe(404);
  });
});
