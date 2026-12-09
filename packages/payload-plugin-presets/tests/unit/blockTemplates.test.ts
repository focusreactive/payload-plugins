import type { Config, PayloadRequest } from "payload";

import { describe, expect, it, vi } from "vitest";

import type { BlockTemplates } from "../../src/blockTemplates";

import { createPresetBlockTemplates, PRESET_TEMPLATES_LIMIT } from "../../src/blockTemplates";
import { presetsPlugin } from "../../src/plugin";

const HERO_PRESET = {
  id: 7,
  name: "Launch hero",
  presetBlock: [
    {
      author: 12,
      blockName: "Kept out",
      blockType: "hero",
      either: { relationTo: "pages", value: 4 },
      experiment: "a",
      id: "row-1",
      links: [
        { id: "link-1", label: "Docs" },
        { id: "link-2", label: "Pricing" },
      ],
      story: {
        root: { children: [{ id: "node-1", type: "block" }], type: "root" },
      },
      title: "Ship faster",
    },
  ],
  preview: 3,
};

const QUOTE_PRESET = {
  id: "q-1",
  name: "Customer quote",
  presetBlock: [{ blockType: "quote", id: "row-2", quote: "Great" }],
  preview: null,
};

const HERO_PICTURE = { alt: "A hero", id: 3, url: "/media/hero.png" };

type Found = { collection: string } & Record<string, unknown>;

type Asked = { media?: unknown[]; user?: object; presetsHoldATenant?: boolean };

const requestWith = (
  presets: unknown[],
  { media = [HERO_PICTURE], presetsHoldATenant = true, user = { id: 1 } }: Asked = {}
) => {
  const find = vi.fn(async ({ collection }: Found) => ({
    docs: collection === "media" ? media : presets,
  }));
  const findByID = vi.fn(async (_asked: Found): Promise<unknown> => null);
  const payload = {
    collections: {
      pages: { config: { flattenedFields: [{ name: "title" }] } },
      presets: {
        config: { flattenedFields: presetsHoldATenant ? [{ name: "tenant" }] : [{ name: "name" }] },
      },
      sites: { config: { flattenedFields: [{ name: "tenant" }] } },
    },
    find,
    findByID,
    globals: { config: [] },
  };
  const findsOf = (collection: string) =>
    find.mock.calls.map(([asked]) => asked).filter((asked) => asked.collection === collection);
  return { find, findByID, findsOf, req: { payload, user } as unknown as PayloadRequest };
};

const tenantAskedFor = (findsOf: (collection: string) => Found[]) => {
  const [asked] = findsOf("presets");
  const where = (asked?.where ?? {}) as Record<string, unknown>;
  return where.tenant;
};

const BASE_CONFIG: Config = {
  collections: [
    {
      fields: [
        {
          blocks: [{ fields: [{ name: "title", type: "text" }], slug: "hero" }],
          name: "layout",
          type: "blocks",
        },
      ],
      slug: "pages",
    },
  ],
} as unknown as Config;

const providerOf = (config: Config): BlockTemplates => {
  const { visualEditing } = config.custom as { visualEditing: { blockTemplates: BlockTemplates } };
  return visualEditing.blockTemplates;
};

describe("the presets as templates of a new block on the page", () => {
  const provide = createPresetBlockTemplates({
    excludeKeys: ["id", "blockType", "blockName", "experiment"],
    mediaCollection: "media",
    presetTypes: ["hero", "quote", "card"],
    slug: "presets",
  });

  it("reads the presets of the blocks asked for as the user of the request, in the locale asked for alone", async () => {
    const { findsOf, req } = requestWith([]);

    await provide({ blockSlugs: ["hero", "quote"], locale: "de", req });

    expect(findsOf("presets")).toEqual([
      {
        collection: "presets",
        depth: 0,
        fallbackLocale: false,
        limit: PRESET_TEMPLATES_LIMIT,
        locale: "de",
        overrideAccess: false,
        pagination: false,
        req,
        select: { name: true, presetBlock: true, preview: true },
        user: req.user,
        where: {
          or: [
            { "presetBlock.blockType": { equals: "hero" } },
            { "presetBlock.blockType": { equals: "quote" } },
          ],
        },
      },
    ]);
  });

  it("names no locale for a project without locales, and reads nothing when no block with presets is asked for", async () => {
    const { find, findsOf, req } = requestWith([]);

    await provide({ blockSlugs: ["hero"], locale: undefined, req });
    const [asked] = findsOf("presets");
    expect(asked).not.toHaveProperty("locale");
    expect(asked).not.toHaveProperty("fallbackLocale");

    find.mockClear();
    expect(await provide({ blockSlugs: ["banner"], locale: "en", req })).toEqual([]);
    expect(find).not.toHaveBeenCalled();
  });

  it("gives each preset its name, its block type and the picture of its preview, read in one go as the user", async () => {
    const { findsOf, req } = requestWith([HERO_PRESET, QUOTE_PRESET, { ...HERO_PRESET, id: 8 }]);

    const templates = await provide({ blockSlugs: ["hero", "quote"], locale: "en", req });

    expect(templates.map(({ data: _data, ...template }) => template)).toEqual([
      {
        blockType: "hero",
        id: "7",
        imageAltText: "A hero",
        imageURL: "/media/hero.png",
        label: "Launch hero",
      },
      { blockType: "quote", id: "q-1", label: "Customer quote" },
      {
        blockType: "hero",
        id: "8",
        imageAltText: "A hero",
        imageURL: "/media/hero.png",
        label: "Launch hero",
      },
    ]);
    expect(findsOf("media")).toEqual([
      {
        collection: "media",
        depth: 0,
        limit: 1,
        overrideAccess: false,
        pagination: false,
        req,
        user: req.user,
        where: { id: { in: [3] } },
      },
    ]);
  });

  it("shows a preset without a picture when the user may not read its preview, and reads no media when no preset has one", async () => {
    const hidden = requestWith([HERO_PRESET], { media: [] });
    const [template] = await provide({ blockSlugs: ["hero"], locale: "en", req: hidden.req });
    expect(template).not.toHaveProperty("imageURL");

    const without = requestWith([QUOTE_PRESET]);
    await provide({ blockSlugs: ["quote"], locale: "en", req: without.req });
    expect(without.findsOf("media")).toEqual([]);
  });

  it("gives the fields of the block without the ids and names of rows, and what it relates to as stored", async () => {
    const { req } = requestWith([HERO_PRESET]);

    const [template] = await provide({ blockSlugs: ["hero"], locale: "en", req });

    expect(template?.data).toEqual({
      author: 12,
      either: { relationTo: "pages", value: 4 },
      links: [{ label: "Docs" }, { label: "Pricing" }],
      story: { root: { children: [{ id: "node-1", type: "block" }], type: "root" } },
      title: "Ship faster",
    });
  });

  it("keeps the type of a block inside the block, which names what that row is", async () => {
    const withCards = {
      ...HERO_PRESET,
      presetBlock: [
        {
          blockType: "hero",
          cards: [
            {
              blockName: "First",
              blockType: "card",
              experiment: "a",
              id: "card-1",
              links: [{ id: "link-1", label: "More" }],
            },
          ],
          id: "row-1",
        },
      ],
    };
    const { req } = requestWith([withCards]);

    const [template] = await provide({ blockSlugs: ["hero"], locale: "en", req });

    expect(template?.data).toEqual({
      cards: [{ blockType: "card", links: [{ label: "More" }] }],
    });
  });

  it("leaves out a preset without a name in the locale, as the drawer of the admin does", async () => {
    const unnamed = { ...HERO_PRESET, id: 9, name: null };
    const { req } = requestWith([unnamed, HERO_PRESET]);

    const inALocale = await provide({ blockSlugs: ["hero"], locale: "de", req });
    const withoutLocales = await provide({ blockSlugs: ["hero"], locale: undefined, req });

    expect(inALocale.map(({ id }) => id)).toEqual(["7"]);
    expect(withoutLocales.map(({ id, label }) => [id, label])).toEqual([
      ["9", "9"],
      ["7", "Launch hero"],
    ]);
  });

  it("leaves out a preset that holds no block or one of a block not asked for", async () => {
    const { req } = requestWith([
      { id: 1, name: "Empty", presetBlock: [] },
      { id: 2, name: "No block" },
      QUOTE_PRESET,
      HERO_PRESET,
    ]);

    const templates = await provide({ blockSlugs: ["hero"], locale: "en", req });

    expect(templates.map(({ id }) => id)).toEqual(["7"]);
  });

  describe("asked for one template", () => {
    it("reads that preset alone, under the same conditions, and no picture", async () => {
      const { findsOf, req } = requestWith([HERO_PRESET]);

      const templates = await provide({
        blockSlugs: ["hero"],
        locale: "en",
        req,
        templateId: "7",
      });

      expect(findsOf("presets")[0]?.where).toEqual({
        id: { equals: "7" },
        or: [{ "presetBlock.blockType": { equals: "hero" } }],
      });
      expect(findsOf("media")).toEqual([]);
      expect(templates).toEqual([
        { blockType: "hero", data: expect.any(Object), id: "7", label: "Launch hero" },
      ]);
    });
  });

  describe("in a project with tenants", () => {
    it("reads the presets of the tenant of the user, an id or a document", async () => {
      const byId = requestWith([], { user: { id: 1, tenant: 5 } });
      const byDocument = requestWith([], { user: { id: 1, tenant: { id: "t-9" } } });

      await provide({ blockSlugs: ["hero"], locale: "en", req: byId.req });
      await provide({ blockSlugs: ["hero"], locale: "en", req: byDocument.req });

      expect(tenantAskedFor(byId.findsOf)).toEqual({ equals: 5 });
      expect(tenantAskedFor(byDocument.findsOf)).toEqual({ equals: "t-9" });
    });

    it("reads the presets of the tenant of the document of the page before the one of the user", async () => {
      const { findByID, findsOf, req } = requestWith([], { user: { id: 1, tenant: 5 } });
      findByID.mockResolvedValue({ id: 2, tenant: 8 });

      await provide({
        blockSlugs: ["hero"],
        document: { collectionSlug: "sites", docId: "2", kind: "collection" },
        locale: "en",
        req,
      });

      expect(findByID).toHaveBeenCalledWith(
        expect.objectContaining({
          collection: "sites",
          depth: 0,
          id: "2",
          overrideAccess: false,
          select: { tenant: true },
          user: req.user,
        })
      );
      expect(tenantAskedFor(findsOf)).toEqual({ equals: 8 });
    });

    it("names no tenant, and reads no document for one, when the presets have no tenant field to filter by", async () => {
      const { findByID, findsOf, req } = requestWith([HERO_PRESET], {
        presetsHoldATenant: false,
        user: { id: 1, tenant: 5 },
      });

      const templates = await provide({
        blockSlugs: ["hero"],
        document: { collectionSlug: "sites", docId: "2", kind: "collection" },
        locale: "en",
        req,
      });

      expect(tenantAskedFor(findsOf)).toBeUndefined();
      expect(findByID).not.toHaveBeenCalled();
      expect(templates.map(({ id }) => id)).toEqual(["7"]);
    });

    it("reads no document whose collection holds no tenant, and names no tenant where there is none", async () => {
      const { findByID, findsOf, req } = requestWith([]);

      await provide({
        blockSlugs: ["hero"],
        document: { collectionSlug: "pages", docId: "2", kind: "collection" },
        locale: "en",
        req,
      });

      expect(findByID).not.toHaveBeenCalled();
      expect(findsOf("presets")[0]?.where).toEqual({
        or: [{ "presetBlock.blockType": { equals: "hero" } }],
      });
    });
  });
});

describe("the presets plugin and visual editing", () => {
  it("offers its presets under the custom key visual editing reads, without importing it", async () => {
    const config = (await presetsPlugin({ access: {} })(BASE_CONFIG)) as Config;
    const { find, req } = requestWith([HERO_PRESET]);

    const templates = await providerOf(config)({ blockSlugs: ["hero"], locale: "en", req });

    expect(templates.map(({ id }) => id)).toEqual(["7"]);
    expect(find.mock.calls[0]?.[0]).toMatchObject({ collection: "presets" });
  });

  it("reads the collection under the slug the project gave it", async () => {
    const config = (await presetsPlugin({ access: {}, slug: "templates" })(BASE_CONFIG)) as Config;
    const { find, req } = requestWith([]);

    await providerOf(config)({ blockSlugs: ["hero"], locale: "en", req });

    expect(find.mock.calls[0]?.[0]).toMatchObject({ collection: "templates" });
  });

  it("keeps what else the config holds for visual editing and under custom", async () => {
    const config = (await presetsPlugin({ access: {} })({
      ...BASE_CONFIG,
      custom: { other: 1, visualEditing: { kept: true } },
    })) as Config;

    expect(config.custom).toMatchObject({ other: 1, visualEditing: { kept: true } });
    expect(typeof providerOf(config)).toBe("function");
  });

  it("leaves the templates another plugin registered before it alone", async () => {
    const ofAnotherPlugin = vi.fn();
    const config = (await presetsPlugin({ access: {} })({
      ...BASE_CONFIG,
      custom: { visualEditing: { blockTemplates: ofAnotherPlugin } },
    })) as Config;

    expect(providerOf(config)).toBe(ofAnotherPlugin);
  });

  it("registers nothing when it is turned off", async () => {
    const config = (await presetsPlugin({ access: {}, enabled: false })(BASE_CONFIG)) as Config;

    expect(config.custom?.visualEditing).toBeUndefined();
  });
});
