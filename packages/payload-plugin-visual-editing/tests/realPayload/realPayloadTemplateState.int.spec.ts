import type { Block, CollectionConfig, FormState, Payload, PayloadRequest } from "payload";

import { BlocksFeature, lexicalEditor } from "@payloadcms/richtext-lexical";
import { fieldSchemasToFormState } from "@payloadcms/ui/forms/fieldSchemasToFormState";
import { buildFieldSchemaMap } from "@payloadcms/ui/utilities/buildFieldSchemaMap/index";
import { createLocalReq } from "payload";
import { reduceFieldsToValues } from "payload/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { RowsForm, RowTemplates } from "../../src/admin/inlineEditing/rowOperation";
import type { SchemaField } from "../../src/shared/editableSchema/schemaOfFields";
import type { PayloadForm } from "../support/payloadForm";

import { createRemovedRows } from "../../src/admin/inlineEditing/removedRows";
import { operateOnRows } from "../../src/admin/inlineEditing/rowOperation";

import { payloadFormOf, turnOf } from "../support/payloadForm";
import { richText, START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";

const LANDINGS = "landings";

const cardBlock: Block = {
  slug: "card",
  fields: [
    { name: "title", type: "text" },
    { name: "text", type: "richText" },
  ],
};

const gridBlock: Block = {
  slug: "grid",
  fields: [
    { name: "title", type: "text" },
    { defaultValue: "wide", name: "width", type: "text" },
    { name: "intro", type: "richText" },
    {
      name: "items",
      type: "array",
      fields: [
        { name: "label", type: "text" },
        { name: "tags", type: "array", fields: [{ name: "name", type: "text" }] },
      ],
    },
    { name: "cards", type: "blocks", blocks: [cardBlock] },
    { name: "image", type: "upload", relationTo: "media" },
    { name: "gallery", type: "upload", relationTo: "media", hasMany: true },
    { name: "author", type: "relationship", relationTo: "authors" },
    { name: "authors", type: "relationship", relationTo: "authors", hasMany: true },
    { name: "either", type: "relationship", relationTo: ["pages", "authors"] },
    { name: "eitherMany", type: "relationship", relationTo: ["pages", "authors"], hasMany: true },
    {
      editor: lexicalEditor({
        features: ({ defaultFeatures }) => [
          ...defaultFeatures,
          BlocksFeature({
            blocks: [{ slug: "callout", fields: [{ name: "text", type: "text" }] }],
          }),
        ],
      }),
      name: "story",
      type: "richText",
    },
  ],
};

const landings: CollectionConfig = {
  slug: LANDINGS,
  fields: [
    { name: "title", type: "text" },
    {
      name: "layout",
      type: "blocks",
      blocks: [gridBlock, { slug: "plain", fields: [{ name: "title", type: "text" }] }],
    },
  ],
};

const TEMPLATE = {
  blockType: "grid",
  data: {
    cards: [
      { blockType: "card", id: "card-of-the-template", text: richText("Fast"), title: "Speed" },
      { blockType: "card", title: "Price" },
    ],
    intro: richText("What you get"),
    items: [
      { id: "item-of-the-template", label: "First", tags: [{ name: "new" }, { name: "hot" }] },
      { label: "Second" },
    ],
    title: "Features",
  },
  id: "t-grid",
};

const EVERY_FIELD = { fields: true, update: true } as never;

const idOfTheBlockIn = (story: unknown) =>
  (story as { root: { children: { fields?: { id?: string } }[] } }).root.children[1]?.fields?.id;

const file = (name: string) => ({
  data: Buffer.from(name),
  mimetype: "text/plain",
  name,
  size: name.length,
});

describe("a row added from a template, with the state Payload builds for its block", () => {
  let payload: Payload;
  let req: PayloadRequest;
  let landingId: number | string;
  let payloadForm: PayloadForm;
  let form: RowsForm;
  let builtFor: { schemaPath: string; state: FormState }[];

  const stateOf = async (schemaPath: string, data: Record<string, unknown>) => {
    const { fieldSchemaMap } = buildFieldSchemaMap({
      collectionSlug: LANDINGS,
      config: payload.config,
      i18n: req.i18n,
    });
    const found = fieldSchemaMap.get(schemaPath);
    const fields = found && "fields" in found ? found.fields : [];
    return fieldSchemasToFormState({
      collectionSlug: LANDINGS,
      data,
      fields,
      fieldSchemaMap,
      id: landingId,
      initialBlockData: data,
      mockRSCs: true,
      operation: "update",
      permissions: {},
      preferences: { fields: {} },
      renderAllFields: false,
      req,
      schemaPath,
      skipValidation: true,
    });
  };

  const templates: RowTemplates = {
    dataOf: async () => structuredClone(TEMPLATE),
    async stateOf(schemaPath, data) {
      const state = await stateOf(schemaPath, data);
      builtFor.push({ schemaPath, state: structuredClone(state) });
      return state;
    },
  };

  const addFromTheTemplate = () =>
    operateOnRows(
      form,
      {
        collectionSlug: LANDINGS,
        docId: String(landingId),
        kind: "collection",
        locale: "en",
        path: "layout",
      },
      { beside: "kept", blockType: "grid", side: "after", templateId: "t-grid", type: "add" },
      turnOf(templates)
    );

  beforeAll(async () => {
    payload = await startRealPayload({ collections: [landings], name: "template-state" });
    req = await createLocalReq({ locale: "en" }, payload);
    const landing = await payload.create({
      collection: LANDINGS as never,
      data: { layout: [{ blockType: "plain", id: "kept", title: "Kept" }], title: "Landing" },
    });
    landingId = landing.id;
    const saved = (await payload.findByID({
      collection: LANDINGS as never,
      depth: 0,
      id: landingId,
    })) as Record<string, unknown>;
    const initial = await stateOf(LANDINGS, saved);
    payloadForm = await payloadFormOf(initial);
    builtFor = [];
    form = {
      actions: payloadForm.actions,
      document: { collectionSlug: LANDINGS, docId: String(landingId), kind: "collection" },
      entity: {
        fields: payload.collections[LANDINGS]?.config.fields as unknown as SchemaField[],
        slug: LANDINGS,
      },
      hasSeveralLocales: false,
      isDisabled: false,
      isSaving: () => false,
      languages: ["en"],
      permissions: EVERY_FIELD,
      readFormState: payloadForm.read,
      referencedBlocks: {},
      removedRows: createRemovedRows(),
      visibilityField: null,
    };
  }, START_TIMEOUT_MS);

  afterAll(async () => {
    await payload.destroy();
  });

  it("is built by Payload at the schema path of the block, with paths that start at the row", async () => {
    const answer = await addFromTheTemplate();

    expect(answer).toMatchObject({ ok: true });
    const [{ schemaPath, state }] = builtFor as [{ schemaPath: string; state: FormState }];
    expect(schemaPath).toBe("landings.layout.grid");
    expect(new Set(Object.keys(state))).toEqual(
      new Set([
        "author",
        "authors",
        "either",
        "eitherMany",
        "gallery",
        "image",
        "story",
        "cards",
        "cards.0.blockName",
        "cards.0.blockType",
        "cards.0.id",
        "cards.0.text",
        "cards.0.title",
        "cards.1.blockName",
        "cards.1.blockType",
        "cards.1.id",
        "cards.1.text",
        "cards.1.title",
        "id",
        "intro",
        "items",
        "items.0.id",
        "items.0.label",
        "items.0.tags",
        "items.0.tags.0.id",
        "items.0.tags.0.name",
        "items.0.tags.1.id",
        "items.0.tags.1.name",
        "items.1.id",
        "items.1.label",
        "items.1.tags",
        "title",
        "width",
      ])
    );
  });

  it("leaves the type of the block to the form, which names it when it adds the row", () => {
    expect(builtFor[0]?.state).not.toHaveProperty("blockType");
    expect(payloadForm.valueAt("layout.1.blockType")).toBe("grid");
    expect(payloadForm.read().layout?.rows?.[1]).toMatchObject({ blockType: "grid" });
  });

  it("holds in the form what the template holds, rows of arrays and blocks inside it and rich text included", () => {
    const values = reduceFieldsToValues(payloadForm.read(), true) as {
      layout: Record<string, unknown>[];
    };

    expect(values.layout).toHaveLength(2);
    expect(values.layout[0]).toMatchObject({ blockType: "plain", id: "kept", title: "Kept" });
    expect(values.layout[1]).toMatchObject({
      blockType: "grid",
      cards: [
        { blockType: "card", text: richText("Fast"), title: "Speed" },
        { blockType: "card", title: "Price" },
      ],
      intro: richText("What you get"),
      items: [{ label: "First", tags: [{ name: "new" }, { name: "hot" }] }, { label: "Second" }],
      title: "Features",
    });
  });

  it("fills what the template leaves out with the default of the field", () => {
    expect(payloadForm.valueAt("layout.1.width")).toBe("wide");
  });

  it("gives the row and every row inside it an id the form made, none of the template or of the document", () => {
    const state = payloadForm.read();
    const ids = [
      ...payloadForm.rowIdsOf("layout").slice(1),
      ...payloadForm.rowIdsOf("layout.1.items"),
      ...payloadForm.rowIdsOf("layout.1.items.0.tags"),
      ...payloadForm.rowIdsOf("layout.1.cards"),
    ];

    expect(ids).toHaveLength(7);
    expect(new Set(ids).size).toBe(7);
    expect(ids).not.toContain("item-of-the-template");
    expect(ids).not.toContain("card-of-the-template");
    expect(ids).not.toContain(String(landingId));
    expect(state["layout.1.items.0.id"]?.value).toBe(payloadForm.rowIdsOf("layout.1.items")[0]);
    expect(state["layout.1.cards.1.id"]?.value).toBe(payloadForm.rowIdsOf("layout.1.cards")[1]);
    expect(state["layout.1.cards"]?.rows?.map(({ blockType }) => blockType)).toEqual([
      "card",
      "card",
    ]);
  });

  it("is saved by Payload as the form holds it", async () => {
    const values = reduceFieldsToValues(payloadForm.read(), true) as {
      layout: Record<string, unknown>[];
    };

    await payload.update({
      collection: LANDINGS as never,
      data: { layout: values.layout } as never,
      id: landingId,
    });
    const saved = (await payload.findByID({
      collection: LANDINGS as never,
      depth: 0,
      id: landingId,
    })) as unknown as { layout: Record<string, unknown>[] };

    expect(saved.layout[1]).toMatchObject({
      blockType: "grid",
      cards: [
        { id: payloadForm.rowIdsOf("layout.1.cards")[0], title: "Speed" },
        { id: payloadForm.rowIdsOf("layout.1.cards")[1], title: "Price" },
      ],
      id: payloadForm.rowIdsOf("layout")[1],
      intro: richText("What you get"),
      items: [
        { id: payloadForm.rowIdsOf("layout.1.items")[0], label: "First" },
        { id: payloadForm.rowIdsOf("layout.1.items")[1], label: "Second" },
      ],
      title: "Features",
      width: "wide",
    });
  });

  it("adds a second row from the same template under ids of its own", async () => {
    const before = new Set([
      ...payloadForm.rowIdsOf("layout"),
      ...payloadForm.rowIdsOf("layout.1.items"),
      ...payloadForm.rowIdsOf("layout.1.cards"),
    ]);

    await addFromTheTemplate();

    const added = [
      payloadForm.rowIdsOf("layout")[1],
      ...payloadForm.rowIdsOf("layout.1.items"),
      ...payloadForm.rowIdsOf("layout.1.cards"),
    ];
    expect(payloadForm.rowIdsOf("layout")).toHaveLength(3);
    expect(added.filter((id) => before.has(id as string))).toEqual([]);
  });

  describe("with what the block relates to and rich text that holds a block", () => {
    type Related = {
      media: number | string;
      photo: number | string;
      author: number | string;
      page: number | string;
    };

    let related: Related;

    const storyWithABlock = () => {
      const story = richText("Read this");
      story.root.children.push({
        fields: { blockName: "", blockType: "callout", id: "block-of-the-template", text: "Mind" },
        format: "",
        type: "block",
        version: 2,
      } as never);
      return story;
    };

    const dataOf = ({ author, media, page, photo }: Related) => ({
      author,
      authors: [author],
      either: { relationTo: "pages", value: page },
      eitherMany: [
        { relationTo: "authors", value: author },
        { relationTo: "pages", value: page },
      ],
      gallery: [photo, media],
      image: media,
      story: storyWithABlock(),
      title: "With relations",
    });

    const addRelated = () => {
      const withRelations: RowTemplates = {
        dataOf: async () => ({ blockType: "grid", data: dataOf(related), id: "t-related" }),
        stateOf,
      };
      return operateOnRows(
        form,
        {
          collectionSlug: LANDINGS,
          docId: String(landingId),
          kind: "collection",
          locale: "en",
          path: "layout",
        },
        { beside: "kept", blockType: "grid", side: "after", templateId: "t-related", type: "add" },
        turnOf(withRelations)
      );
    };

    beforeAll(async () => {
      const media = await payload.create({ collection: "media", data: {}, file: file("a.txt") });
      const photo = await payload.create({ collection: "media", data: {}, file: file("b.txt") });
      const author = await payload.create({ collection: "authors", data: { name: "Ada" } });
      const page = await payload.create({ collection: "pages", data: { title: "Home" } });
      related = { author: author.id, media: media.id, page: page.id, photo: photo.id };
    });

    it("is saved by Payload with the documents it relates to, one and many, of one collection and of several", async () => {
      const answer = await addRelated();
      expect(answer).toMatchObject({ ok: true });
      const values = reduceFieldsToValues(payloadForm.read(), true) as {
        layout: Record<string, unknown>[];
      };

      await payload.update({
        collection: LANDINGS as never,
        data: { layout: values.layout } as never,
        id: landingId,
      });
      const saved = (await payload.findByID({
        collection: LANDINGS as never,
        depth: 0,
        id: landingId,
      })) as unknown as { layout: Record<string, unknown>[] };

      const { story: _story, ...expected } = dataOf(related);
      expect(saved.layout[1]).toMatchObject(expected);
      expect(saved.layout[1]?.story).toMatchObject({
        root: { children: [{ type: "paragraph" }, { fields: { text: "Mind" }, type: "block" }] },
      });
    });

    it("gives the block inside the rich text an id of its own in each row added from the template", async () => {
      const first = idOfTheBlockIn(payloadForm.valueAt("layout.1.story"));

      await addRelated();
      const second = idOfTheBlockIn(payloadForm.valueAt("layout.1.story"));

      expect(first).toMatch(/^[0-9a-f]{24}$/u);
      expect(second).toMatch(/^[0-9a-f]{24}$/u);
      expect(second).not.toBe(first);
      expect(idOfTheBlockIn(payloadForm.valueAt("layout.2.story"))).toBe(first);
    });
  });
});
