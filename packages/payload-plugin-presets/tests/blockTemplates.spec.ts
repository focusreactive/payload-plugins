import type { Config, PayloadRequest } from "payload";

import { describe, expect, it, vi } from "vitest";

import type { BlockTemplates } from "../src/blockTemplates";

import { createPresetBlockTemplates } from "../src/blockTemplates";
import { presetsPlugin } from "../src/plugin";

const HERO_PRESET = {
  id: 7,
  name: "Launch hero",
  presetBlock: [
    {
      blockName: "Kept out",
      blockType: "hero",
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
  preview: { alt: "A hero", id: 3, url: "/media/hero.png" },
};

const QUOTE_PRESET = {
  id: "q-1",
  name: "Customer quote",
  presetBlock: [{ blockType: "quote", id: "row-2", quote: "Great" }],
  preview: 4,
};

const requestWith = (docs: unknown[]) => {
  const find = vi.fn(async () => ({ docs }));
  const user = { id: 1 };
  return { find, req: { payload: { find }, user } as unknown as PayloadRequest };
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
    slug: "presets",
  });

  it("reads the presets as the user of the request, in the locale asked for", async () => {
    const { find, req } = requestWith([]);

    await provide({ blockSlugs: ["hero"], locale: "de", req });

    expect(find).toHaveBeenCalledWith({
      collection: "presets",
      depth: 1,
      locale: "de",
      overrideAccess: false,
      pagination: false,
      req,
      user: req.user,
    });
  });

  it("names no locale for a project without locales", async () => {
    const { find, req } = requestWith([]);

    await provide({ blockSlugs: ["hero"], locale: undefined, req });

    expect(find.mock.calls[0]?.[0]).not.toHaveProperty("locale");
  });

  it("gives each preset its name, its block type and the picture of its preview", async () => {
    const { req } = requestWith([HERO_PRESET, QUOTE_PRESET]);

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
    ]);
  });

  it("gives the fields of the block without the ids and names of rows, at every depth", async () => {
    const { req } = requestWith([HERO_PRESET]);

    const [template] = await provide({ blockSlugs: ["hero"], locale: "en", req });

    expect(template?.data).toEqual({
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

  it("gives only the presets of the blocks asked for", async () => {
    const { req } = requestWith([HERO_PRESET, QUOTE_PRESET]);

    const templates = await provide({ blockSlugs: ["quote"], locale: "en", req });

    expect(templates.map(({ id }) => id)).toEqual(["q-1"]);
  });

  it("leaves out a preset that holds no block", async () => {
    const { req } = requestWith([
      { id: 1, name: "Empty", presetBlock: [] },
      { id: 2, name: "No block type", presetBlock: [{ title: "x" }] },
      null,
    ]);

    expect(await provide({ blockSlugs: ["hero"], locale: "en", req })).toEqual([]);
  });
});

describe("the presets plugin and visual editing", () => {
  it("offers its presets under the custom key visual editing reads, without importing it", async () => {
    const config = presetsPlugin()(BASE_CONFIG) as Config;
    const { find, req } = requestWith([HERO_PRESET]);

    const templates = await providerOf(config)({ blockSlugs: ["hero"], locale: "en", req });

    expect(templates.map(({ id }) => id)).toEqual(["7"]);
    expect(find.mock.calls[0]?.[0]).toMatchObject({ collection: "presets" });
  });

  it("reads the collection under the slug the project gave it", async () => {
    const config = presetsPlugin({ slug: "templates" })(BASE_CONFIG) as Config;
    const { find, req } = requestWith([]);

    await providerOf(config)({ blockSlugs: ["hero"], locale: "en", req });

    expect(find.mock.calls[0]?.[0]).toMatchObject({ collection: "templates" });
  });

  it("keeps what else the config holds for visual editing and under custom", () => {
    const config = presetsPlugin()({
      ...BASE_CONFIG,
      custom: { other: 1, visualEditing: { kept: true } },
    }) as Config;

    expect(config.custom).toMatchObject({ other: 1, visualEditing: { kept: true } });
    expect(typeof providerOf(config)).toBe("function");
  });

  it("leaves the templates another plugin registered before it alone", () => {
    const ofAnotherPlugin = vi.fn();
    const config = presetsPlugin()({
      ...BASE_CONFIG,
      custom: { visualEditing: { blockTemplates: ofAnotherPlugin } },
    }) as Config;

    expect(providerOf(config)).toBe(ofAnotherPlugin);
  });

  it("registers nothing when it is turned off", () => {
    const config = presetsPlugin({ enabled: false })(BASE_CONFIG) as Config;

    expect(config.custom).toBeUndefined();
  });
});
