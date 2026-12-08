import type { Access, Block, CollectionConfig, Payload } from "payload";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { newRowOf } from "../../src/index";

import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";
import { EDITOR, OUTSIDER, READER, signIn, WRITER } from "../support/unsavedRichTextRequests";

const SITES = "sites";

const everyoneButTheReader: Access = ({ req }) => req.user?.email !== READER.email;

const heroBlock: Block = {
  slug: "hero",
  fields: [
    { defaultValue: "Default heading", name: "heading", type: "text" },
    {
      type: "row",
      fields: [
        { defaultValue: ({ locale }) => `Button (${locale})`, name: "button", type: "text" },
      ],
    },
    {
      name: "media",
      type: "group",
      fields: [{ defaultValue: "left", name: "side", type: "text" }],
    },
    { name: "cards", type: "array", fields: [{ name: "label", type: "text" }] },
    { name: "note", type: "text" },
  ],
};

const quoteBlock: Block = { slug: "quote", fields: [{ name: "quote", type: "text" }] };

const sites: CollectionConfig = {
  slug: SITES,
  access: { update: everyoneButTheReader },
  fields: [
    { name: "layout", type: "blocks", blocks: [heroBlock, quoteBlock] },
    { name: "filtered", type: "blocks", blocks: [heroBlock, quoteBlock], filterOptions: ["quote"] },
    {
      name: "links",
      type: "array",
      fields: [{ defaultValue: "Read more", name: "label", type: "text" }],
    },
    {
      access: { update: ({ req }) => req.user?.email !== WRITER.email },
      name: "guarded",
      type: "array",
      fields: [{ name: "label", type: "text" }],
    },
  ],
  versions: { drafts: true },
};

const TEMPLATE = {
  blockType: "hero",
  data: { blockType: "quote", heading: "Ship faster", id: "of-the-template" },
  id: "t-hero",
  label: "Launch hero",
};

describe("the data of a row the editor is about to add, for the site to render", () => {
  let payload: Payload;
  let editor: Headers;
  let siteId: string;

  const rowOf = (path: string, extra: object = {}) => ({
    collectionSlug: SITES,
    docId: siteId,
    kind: "collection",
    locale: "en",
    path,
    ...extra,
  });

  beforeAll(async () => {
    payload = await startRealPayload({
      collections: [sites],
      name: "new-row",
      plugin: { inlineEditing: true, instantPreview: true },
    });
    editor = await signIn(payload, EDITOR);
  }, START_TIMEOUT_MS);

  beforeEach(async () => {
    const site = await payload.create({
      collection: SITES as never,
      data: { layout: [], links: [] } as never,
      draft: true,
    });
    siteId = String(site.id);
  });

  afterAll(async () => {
    await payload.destroy();
  });

  it("holds the defaults of the block in the locale of the page, with an id and the block type", async () => {
    const row = await newRowOf({
      headers: editor,
      payload,
      row: rowOf("layout", { blockType: "hero", locale: "de" }),
    });

    expect(row).toEqual({
      blockType: "hero",
      button: "Button (de)",
      cards: [],
      heading: "Default heading",
      id: expect.stringMatching(/^[0-9a-f]{24}$/u),
      media: { side: "left" },
    });
  });

  it("holds the defaults of an item of an array", async () => {
    const row = await newRowOf({ headers: editor, payload, row: rowOf("links") });

    expect(row).toEqual({ id: expect.any(String), label: "Read more" });
  });

  it("holds the data of a template of the block over its defaults, never its id or another block type", async () => {
    const row = await newRowOf({
      blockTemplates: () => [TEMPLATE],
      headers: editor,
      payload,
      row: rowOf("layout", { blockType: "hero", templateId: "t-hero" }),
    });

    expect(row).toMatchObject({ blockType: "hero", heading: "Ship faster" });
    expect(row?.id).not.toBe("of-the-template");
  });

  it("is none for a block the field does not offer, a template of another block or an unknown one", async () => {
    const asked = [
      rowOf("filtered", { blockType: "hero" }),
      rowOf("layout", { blockType: "gallery" }),
      rowOf("layout"),
      rowOf("links", { blockType: "hero" }),
      rowOf("layout", { blockType: "quote", templateId: "t-hero" }),
      rowOf("layout", { blockType: "hero", templateId: "t-unknown" }),
      rowOf("layout", { blockType: "hero", locale: "fr" }),
      rowOf("nowhere", { blockType: "hero" }),
      { ...rowOf("layout", { blockType: "hero" }), docId: "404" },
      "layout",
    ];

    for (const row of asked) {
      expect(
        await newRowOf({ blockTemplates: () => [TEMPLATE], headers: editor, payload, row })
      ).toBeNull();
    }
  });

  it("is none for a visitor, an editor who may not change the document or the field, and one who may not edit inline", async () => {
    const outsider = await signIn(payload, OUTSIDER);
    const { docs } = await payload.find({
      collection: "users",
      where: { email: { equals: OUTSIDER.email } },
    });
    await payload.update({
      collection: "users",
      data: { deniedCapabilities: ["editInline"] } as never,
      id: docs[0]!.id,
    });
    const reader = await signIn(payload, READER);
    const writer = await signIn(payload, WRITER);
    const hero = rowOf("layout", { blockType: "hero" });

    expect(await newRowOf({ headers: new Headers(), payload, row: hero })).toBeNull();
    expect(await newRowOf({ headers: outsider, payload, row: hero })).toBeNull();
    expect(await newRowOf({ headers: reader, payload, row: hero })).toBeNull();
    expect(await newRowOf({ headers: writer, payload, row: rowOf("guarded") })).toBeNull();
    expect(await newRowOf({ headers: writer, payload, row: rowOf("links") })).not.toBeNull();
  });
});
