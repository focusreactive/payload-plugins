import { translationLanguages } from "../../server/features/_lib/translationLanguages";
import { describe, it, expect, vi } from "vitest";
import type { Field } from "payload";
import { TranslationPipeline } from "../../core/translation-pipeline/TranslationPipeline";
import { everySelectableAddress } from "./fixtures/selection";
import { paragraph, richText, text } from "./fixtures/lexical";
import type { BlockLike } from "../../core/kernel/field-traversal/index";
import type {
  TranslationInput,
  TranslationOutput,
  TranslationProvider,
} from "../../core/domain/translation-providers/index";
import { DEFAULT_LIST_POLICY } from "../../core/domain/row-pairing/index";

const createMockProvider = (): TranslationProvider => ({
  translate: vi.fn().mockImplementation(async (input: TranslationInput) => {
    const result: TranslationOutput = {};
    for (const [key, value] of Object.entries(input)) {
      result[Number(key)] =
        value.kind === "text"
          ? { kind: "text", text: `TR_${value.text}` }
          : {
              kind: "segments",
              segments: value.segments.map((s) => ({ id: s.id, text: `TR_${s.text ?? ""}` })),
            };
    }
    return result;
  }),
});

describe("TranslationPipeline", () => {
  describe("basic translation", () => {
    it("translates simple text fields", async () => {
      const schema: Field[] = [{ name: "title", type: "text", localized: true }];
      const sourceData = { title: "Hello" };
      const targetData = {};

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: everySelectableAddress(sourceData, schema),
        ...translationLanguages(),
      });

      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData).toEqual({ title: "TR_Hello" });
      expect(provider.translate).toHaveBeenCalledWith(
        { 0: { kind: "text", text: "Hello" } },
        {
          sourceLng: "en",
          targetLng: "ru",
          document: { kind: "collection", collection: "docs", id: "1" },
        }
      );
    });

    it("translates multiple fields", async () => {
      const schema: Field[] = [
        { name: "title", type: "text", localized: true },
        { name: "description", type: "textarea", localized: true },
      ];
      const sourceData = { title: "Hello", description: "World" };
      const targetData = {};

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: everySelectableAddress(sourceData, schema),
        ...translationLanguages(),
      });

      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData).toEqual({ title: "TR_Hello", description: "TR_World" });
    });

    it("translates nested fields in groups", async () => {
      const schema: Field[] = [
        {
          name: "meta",
          type: "group",
          fields: [{ name: "title", type: "text", localized: true }],
        },
      ];
      const sourceData = { meta: { title: "Hello" } };
      const targetData = {};

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: everySelectableAddress(sourceData, schema),
        ...translationLanguages(),
      });

      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData).toEqual({ meta: { title: "TR_Hello" } });
    });

    it("translates array items", async () => {
      const schema: Field[] = [
        {
          name: "items",
          type: "array",
          fields: [{ name: "label", type: "text", localized: true }],
        },
      ];
      const sourceData = {
        items: [
          { id: "1", label: "First" },
          { id: "2", label: "Second" },
        ],
      };
      const targetData = {};

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: everySelectableAddress(sourceData, schema),
        ...translationLanguages(),
      });

      if (!result.sent) throw new Error("nothing was sent");
      // Non-localized array → shared rows → id kept so Payload updates them in place.
      expect(result.translatedData).toEqual({
        items: [
          { id: "1", label: "TR_First" },
          { id: "2", label: "TR_Second" },
        ],
      });
    });
  });

  describe("richText translation", () => {
    it("translates richText text nodes", async () => {
      const schema: Field[] = [{ name: "content", type: "richText", localized: true }];
      const sourceData = {
        content: {
          root: {
            type: "root",
            children: [
              {
                type: "paragraph",
                children: [{ type: "text", text: "Hello", version: 1 }],
                version: 1,
              },
            ],
            version: 1,
          },
        },
      };
      const targetData = {};

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: everySelectableAddress(sourceData, schema),
        ...translationLanguages(),
      });

      if (!result.sent) throw new Error("nothing was sent");
      // The richText structure should have translated text nodes
      const content = result.translatedData.content as {
        root: { children: { children: { text: string }[] }[] };
      };
      expect(content.root.children[0].children[0].text).toBe("TR_Hello");
    });
  });

  describe("richText with nested Lexical blocks", () => {
    it("translates text nodes and preserves block node fields (upload, arrays) unchanged", async () => {
      const schema: Field[] = [{ name: "content", type: "richText", localized: true }];
      const sourceData = {
        content: {
          root: {
            type: "root",
            children: [
              {
                type: "paragraph",
                children: [{ type: "text", text: "Intro text", version: 1 }],
                version: 1,
              },
              {
                type: "block",
                fields: {
                  blockType: "logoItems",
                  items: [
                    { id: "item-1", image: 5, caption: "First logo" },
                    { id: "item-2", image: 10, caption: "Second logo" },
                  ],
                },
                version: 1,
              },
              {
                type: "paragraph",
                children: [{ type: "text", text: "Outro text", version: 1 }],
                version: 1,
              },
            ],
            version: 1,
          },
        },
      };
      const targetData = {};

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "es",
        selection: everySelectableAddress(sourceData, schema),
        ...translationLanguages(),
      });

      if (!result.sent) throw new Error("nothing was sent");
      const root = (result.translatedData.content as any).root;

      // Text nodes are translated
      expect(root.children[0].children[0].text).toBe("TR_Intro text");
      expect(root.children[2].children[0].text).toBe("TR_Outro text");

      // Block node fields are preserved as-is (upload IDs stay as numbers, not populated objects)
      const blockFields = root.children[1].fields;
      expect(blockFields.blockType).toBe("logoItems");
      expect(blockFields.items).toHaveLength(2);
      expect(blockFields.items[0].image).toBe(5);
      expect(blockFields.items[1].image).toBe(10);
      expect(blockFields.items[0].caption).toBe("First logo");
    });

    it("preserves block nodes with upload fields when target has existing richText", async () => {
      const schema: Field[] = [{ name: "content", type: "richText", localized: true }];
      const blockNode = {
        type: "block",
        fields: {
          blockType: "imageGallery",
          images: [
            { id: "img-1", file: 42 },
            { id: "img-2", file: 43 },
          ],
        },
        version: 1,
      };
      const sourceData = {
        content: {
          root: {
            type: "root",
            children: [
              {
                type: "paragraph",
                children: [{ type: "text", text: "Hello", version: 1 }],
                version: 1,
              },
              blockNode,
            ],
            version: 1,
          },
        },
      };
      const targetData = {
        content: {
          root: {
            type: "root",
            children: [
              {
                type: "paragraph",
                children: [{ type: "text", text: "Hola", version: 1 }],
                version: 1,
              },
              blockNode,
            ],
            version: 1,
          },
        },
      };

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "es",
        selection: everySelectableAddress(sourceData, schema),
        ...translationLanguages(),
      });

      if (!result.sent) throw new Error("nothing was sent");
      const root = (result.translatedData.content as any).root;

      // Text translated
      expect(root.children[0].children[0].text).toBe("TR_Hello");

      // Block fields preserved with original upload IDs
      expect(root.children[1].fields.images[0].file).toBe(42);
      expect(root.children[1].fields.images[1].file).toBe(43);
    });

    it("handles richText with only block nodes (no text to translate)", async () => {
      const schema: Field[] = [{ name: "content", type: "richText", localized: true }];
      const sourceData = {
        content: {
          root: {
            type: "root",
            children: [
              {
                type: "block",
                fields: {
                  blockType: "banner",
                  image: 99,
                  altText: "Banner image",
                },
                version: 1,
              },
            ],
            version: 1,
          },
        },
      };
      const targetData = {};

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "es",
        selection: everySelectableAddress(sourceData, schema),
        ...translationLanguages(),
      });

      expect(result).toEqual({ sent: false });
      expect(provider.translate).not.toHaveBeenCalled();
    });
  });

  describe("what the selection leaves out", () => {
    it("translates every leaf the selection names", async () => {
      const schema: Field[] = [{ name: "title", type: "text", localized: true }];
      const sourceData = { title: "Hello" };
      const targetData = { title: "Existing translation" };

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: everySelectableAddress(sourceData, schema),
        ...translationLanguages(),
      });

      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData.title).toBe("TR_Hello");
    });

    it("keeps the target text of a leaf the selection left out", async () => {
      const schema: Field[] = [
        { name: "title", type: "text", localized: true },
        { name: "description", type: "text", localized: true },
      ];
      const sourceData = { title: "Hello", description: "World" };
      const targetData = { title: "Existing", description: "" };

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: ["description"],
        ...translationLanguages(),
      });

      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData).toEqual({
        title: "Existing",
        description: "TR_World",
      });
    });

    it("keeps the target translation of a rich text field the selection left out", async () => {
      const schema: Field[] = [
        { name: "title", type: "text", localized: true },
        { name: "body", type: "richText", localized: true },
      ];
      const sourceData = {
        title: "New title",
        body: richText([paragraph([text("English body")])]),
      };
      const targetBody = richText([paragraph([text("Deutscher Text")])]);
      const targetData = {
        title: "Alter Titel",
        body: structuredClone(targetBody),
      };

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({ translationProvider: provider });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "de",
        selection: ["title"],
        ...translationLanguages(),
      });

      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData).toEqual({
        title: "TR_New title",
        body: targetBody,
      });
      expect(provider.translate).toHaveBeenCalledWith(
        { 0: { kind: "text", text: "New title" } },
        expect.anything()
      );
    });

    const sectionEmbed: BlockLike = {
      slug: "section",
      fields: [
        { name: "heading", type: "text", localized: true },
        { name: "content", type: "richText", localized: true },
      ],
    };

    const bodyWithSection = (prose: string, heading: string, inner: string) =>
      richText([
        paragraph([text(prose)]),
        {
          type: "block",
          version: 2,
          fields: {
            id: "s1",
            blockType: "section",
            heading,
            content: richText([paragraph([text(inner)])]),
          },
        },
      ]);

    it("keeps the target translation of a rich text field with embedded blocks when left out", async () => {
      const schema: Field[] = [
        { name: "title", type: "text", localized: true },
        { name: "body", type: "richText", localized: true },
      ];

      const sourceData = {
        title: "New title",
        body: bodyWithSection("English prose", "English heading", "English inner"),
      };
      const targetBody = bodyWithSection("Deutscher Text", "Deutsche Überschrift", "Innerer Text");
      const targetData = {
        title: "Alter Titel",
        body: structuredClone(targetBody),
      };

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({ translationProvider: provider });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "de",
        selection: ["title"],
        ...translationLanguages([sectionEmbed]),
      });

      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData).toEqual({
        title: "TR_New title",
        body: targetBody,
      });
    });

    it("translates a selected rich text with embedded blocks and nested rich text while keeping an unselected rich text", async () => {
      const schema: Field[] = [
        { name: "body", type: "richText", localized: true },
        { name: "footer", type: "richText", localized: true },
      ];

      const sourceData = {
        body: bodyWithSection("English prose", "English heading", "English inner"),
        footer: richText([paragraph([text("English footer")])]),
      };
      const targetFooter = richText([paragraph([text("Deutsche Fußzeile")])]);
      const targetData = {
        body: bodyWithSection("Alter Text", "Alte Überschrift", "Alter Inhalt"),
        footer: structuredClone(targetFooter),
      };

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({ translationProvider: provider });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "de",
        selection: ["body"],
        ...translationLanguages([sectionEmbed]),
      });

      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData).toEqual({
        body: bodyWithSection("TR_English prose", "TR_English heading", "TR_English inner"),
        footer: targetFooter,
      });
    });

    it("translates a selected rich text whose only text is inside an embedded block while keeping an unselected rich text", async () => {
      const cta: BlockLike = {
        slug: "cta",
        fields: [{ name: "heading", type: "text", localized: true }],
      };
      const schema: Field[] = [
        { name: "body", type: "richText", localized: true },
        { name: "footer", type: "richText", localized: true },
      ];
      const blockOnly = (heading: string) =>
        richText([
          {
            type: "block",
            version: 2,
            fields: { id: "b1", blockType: "cta", heading },
          },
        ]);

      const sourceData = {
        body: blockOnly("Buy now"),
        footer: richText([paragraph([text("English footer")])]),
      };
      const targetFooter = richText([paragraph([text("Deutsche Fußzeile")])]);
      const targetData = {
        body: blockOnly("Jetzt kaufen"),
        footer: structuredClone(targetFooter),
      };

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({ translationProvider: provider });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "de",
        selection: ["body"],
        ...translationLanguages([cta]),
      });

      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData).toEqual({
        body: blockOnly("TR_Buy now"),
        footer: targetFooter,
      });
    });

    it("keeps the target translation of a rich text field whose source holds no translatable text", async () => {
      const schema: Field[] = [
        { name: "title", type: "text", localized: true },
        { name: "body", type: "richText", localized: true },
      ];
      const sourceData = {
        title: "New title",
        body: richText([paragraph([text("   ")])]),
      };
      const targetBody = richText([paragraph([text("Deutscher Text")])]);
      const targetData = {
        title: "Alter Titel",
        body: structuredClone(targetBody),
      };

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({ translationProvider: provider });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "de",
        selection: ["title", "body"],
        ...translationLanguages(),
      });

      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData).toEqual({
        title: "TR_New title",
        body: targetBody,
      });
    });
  });

  describe("early exit conditions", () => {
    it("sends nothing when no localized fields", async () => {
      const schema: Field[] = [{ name: "slug", type: "text", localized: false }];
      const sourceData = { slug: "hello" };
      const targetData = {};

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: everySelectableAddress(sourceData, schema),
        ...translationLanguages(),
      });

      expect(result).toEqual({ sent: false });
      expect(provider.translate).not.toHaveBeenCalled();
    });

    it("sends nothing when the selection names nothing", async () => {
      const schema: Field[] = [{ name: "title", type: "text", localized: true }];
      const sourceData = { title: "Hello" };
      const targetData = { title: "Already translated" };

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: [],
        ...translationLanguages(),
      });

      expect(result).toEqual({ sent: false });
      expect(provider.translate).not.toHaveBeenCalled();
    });

    it("sends nothing when source fields are empty", async () => {
      const schema: Field[] = [{ name: "title", type: "text", localized: true }];
      const sourceData = { title: "" };
      const targetData = {};

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: everySelectableAddress(sourceData, schema),
        ...translationLanguages(),
      });

      expect(result).toEqual({ sent: false });
    });
  });

  describe("data mutation", () => {
    it("returns translated data without mutating original sourceData", async () => {
      const schema: Field[] = [{ name: "title", type: "text", localized: true }];
      const sourceData = { title: "Hello" };
      const targetData = {};

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: everySelectableAddress(sourceData, schema),
        ...translationLanguages(),
      });

      // Result contains translated data
      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData.title).toBe("TR_Hello");
      // Original sourceData is NOT mutated (pipeline works on filtered copy)
      expect(sourceData.title).toBe("Hello");
    });
  });

  describe("full document shape preservation", () => {
    it("preserves non-localized fields in result", async () => {
      const schema: Field[] = [
        { name: "title", type: "text", localized: true },
        { name: "slug", type: "text", localized: false },
        { name: "order", type: "number", localized: false },
      ];
      const sourceData = { title: "Hello", slug: "hello", order: 1 };
      const targetData = {};

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: everySelectableAddress(sourceData, schema),
        ...translationLanguages(),
      });

      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData).toEqual({
        title: "TR_Hello",
        slug: "hello",
        order: 1,
      });
    });

    it("preserves existing target non-localized values", async () => {
      const schema: Field[] = [
        { name: "title", type: "text", localized: true },
        { name: "slug", type: "text", localized: false },
      ];
      const sourceData = { title: "Hello", slug: "hello" };
      const targetData = { title: "", slug: "other-slug" };

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: everySelectableAddress(sourceData, schema),
        ...translationLanguages(),
      });

      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData).toEqual({
        title: "TR_Hello",
        slug: "other-slug",
      });
    });

    it("keeps a left-out leaf's target text in the full document shape", async () => {
      const schema: Field[] = [
        { name: "title", type: "text", localized: true },
        { name: "description", type: "text", localized: true },
        { name: "slug", type: "text", localized: false },
      ];
      const sourceData = { title: "Hello", description: "World", slug: "hello" };
      const targetData = { title: "Translated", description: "", slug: "other" };

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: ["description"],
        ...translationLanguages(),
      });

      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData).toEqual({
        title: "Translated",
        description: "TR_World",
        slug: "other",
      });
    });
  });

  describe("nested structures", () => {
    it("sends one element of an array and leaves its sibling alone", async () => {
      const schema: Field[] = [
        {
          name: "items",
          type: "array",
          fields: [{ name: "label", type: "text", localized: true }],
        },
      ];
      const sourceData = {
        items: [
          { id: "1", label: "First" },
          { id: "2", label: "Second" },
        ],
      };
      const targetData = {
        items: [
          { id: "1", label: "Translated" },
          { id: "2", label: "" },
        ],
      };

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: ["items.2.label"],
        ...translationLanguages(),
      });

      // Non-localized array → shared rows → id kept.
      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData.items).toEqual([
        { id: "1", label: "Translated" },
        { id: "2", label: "TR_Second" },
      ]);
    });

    it("sends one leaf of a group and leaves its sibling alone", async () => {
      const schema: Field[] = [
        {
          name: "meta",
          type: "group",
          fields: [
            { name: "title", type: "text", localized: true },
            { name: "description", type: "text", localized: true },
          ],
        },
      ];
      const sourceData = { meta: { title: "Hello", description: "World" } };
      const targetData = { meta: { title: "Translated", description: "" } };

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: ["meta.description"],
        ...translationLanguages(),
      });

      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData.meta).toEqual({
        title: "Translated",
        description: "TR_World",
      });
    });

    it("sends one block and leaves its sibling alone", async () => {
      const schema: Field[] = [
        {
          name: "layout",
          type: "blocks",
          blocks: [
            {
              slug: "text",
              fields: [{ name: "content", type: "text", localized: true }],
            },
          ],
        },
      ];
      const sourceData = {
        layout: [
          { id: "1", blockType: "text", content: "Hello" },
          { id: "2", blockType: "text", content: "World" },
        ],
      };
      const targetData = {
        layout: [
          { id: "1", blockType: "text", content: "Translated" },
          { id: "2", blockType: "text", content: "" },
        ],
      };

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: ["layout.2:text.content"],
        ...translationLanguages(),
      });

      // Non-localized blocks → shared rows → id kept.
      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData.layout).toEqual([
        { id: "1", blockType: "text", content: "Translated" },
        { id: "2", blockType: "text", content: "TR_World" },
      ]);
    });
  });

  describe("translateKit.exclude handling", () => {
    it("skips excluded fields from translation", async () => {
      const schema: Field[] = [
        { name: "title", type: "text", localized: true },
        {
          name: "sku",
          type: "text",
          localized: true,
          custom: { translateKit: { exclude: true } },
        },
      ];
      const sourceData = { title: "Hello", sku: "SKU-123" };
      const targetData = { sku: "SKU-456" };

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: everySelectableAddress(sourceData, schema),
        ...translationLanguages(),
      });

      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData.title).toBe("TR_Hello");
      expect(result.translatedData.sku).toBe("SKU-456");
    });

    it("uses source value for excluded fields when target is empty", async () => {
      const schema: Field[] = [
        { name: "title", type: "text", localized: true },
        {
          name: "sku",
          type: "text",
          localized: true,
          custom: { translateKit: { exclude: true } },
        },
      ];
      const sourceData = { title: "Hello", sku: "SKU-123" };
      const targetData = {};

      const provider = createMockProvider();
      const pipeline = new TranslationPipeline({
        translationProvider: provider,
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData,
        sourceLng: "en",
        targetLng: "ru",
        selection: everySelectableAddress(sourceData, schema),
        ...translationLanguages(),
      });

      if (!result.sent) throw new Error("nothing was sent");
      expect(result.translatedData.title).toBe("TR_Hello");
      expect(result.translatedData.sku).toBe("SKU-123");
    });
  });

  describe("reporting back which leaves it translated", () => {
    const schema: Field[] = [
      { name: "title", type: "text", localized: true },
      { name: "body", type: "text", localized: true },
      {
        name: "items",
        type: "array",
        fields: [{ name: "label", type: "text", localized: true }],
      },
    ];
    const sourceData = {
      title: "Hello",
      body: "World",
      items: [{ id: "a1", label: "First" }],
    };

    it("names every leaf it sent, by the same address the receipt is keyed on", async () => {
      const pipeline = new TranslationPipeline({
        translationProvider: createMockProvider(),
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData: {},
        sourceLng: "en",
        targetLng: "de",
        selection: everySelectableAddress(sourceData, schema),
        ...translationLanguages(),
      });

      expect((result.sent ? result.leaves : []).map((leaf) => String(leaf.idPath)).sort()).toEqual([
        "body",
        "items.a1.label",
        "title",
      ]);
    });

    it("names only the leaves it was asked for", async () => {
      const pipeline = new TranslationPipeline({
        translationProvider: createMockProvider(),
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData: { body: "Welt", items: [{ id: "a1", label: "" }] },
        sourceLng: "en",
        targetLng: "de",
        selection: ["title", "items.a1.label"],
        ...translationLanguages(),
      });

      expect((result.sent ? result.leaves : []).map((leaf) => String(leaf.idPath)).sort()).toEqual([
        "items.a1.label",
        "title",
      ]);
    });

    it("sends only the leaves the selection names", async () => {
      const pipeline = new TranslationPipeline({
        translationProvider: createMockProvider(),
      });

      const result = await pipeline.execute({
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "docs", id: "1" },
        schema,
        sourceData,
        targetData: { title: "Hallo", body: "Welt", items: [{ id: "a1", label: "Erste" }] },
        sourceLng: "en",
        targetLng: "de",
        selection: ["title"],
        ...translationLanguages(),
      });

      expect(result.sent && result.leaves).toEqual([{ idPath: "title", answered: true }]);
    });
  });
});
