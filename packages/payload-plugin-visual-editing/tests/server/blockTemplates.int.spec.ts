import type { Config, Payload, Plugin } from "payload";

import { describe, expect, it } from "vitest";

import type { BlockTemplates } from "../../src/index";

import { visualEditingPlugin } from "../../src/index";
import { blockTemplatesOf, readBlockTemplate } from "../../src/server/rowTemplates/blockTemplates";
import { blockSlugsAt } from "../../src/shared/rowsFieldSchema";

const ofTheOption: BlockTemplates = () => [];

const ofAnotherPlugin: BlockTemplates = () => [];

const offeringTemplates: Plugin = (config: Config): Config => ({
  ...config,
  custom: { ...config.custom, visualEditing: { blockTemplates: ofAnotherPlugin } },
});

const withSomethingElse: Plugin = (config) => ({
  ...config,
  custom: { ...config.custom, visualEditing: { blockTemplates: "presets" } },
});

const BASE_CONFIG = { collections: [], globals: [] } as unknown as Config;

const payloadAfter = (plugins: Plugin[]): Payload => {
  let config = BASE_CONFIG;
  for (const plugin of plugins) config = plugin(config) as Config;
  return { config } as unknown as Payload;
};

const visualEditing = visualEditingPlugin({ inlineEditing: true, instantPreview: true });

describe("where the templates of a project come from", () => {
  it("is the custom key of the config, whether its plugin runs before or after visual editing", () => {
    expect(blockTemplatesOf(payloadAfter([offeringTemplates, visualEditing]), undefined)).toBe(
      ofAnotherPlugin
    );
    expect(blockTemplatesOf(payloadAfter([visualEditing, offeringTemplates]), undefined)).toBe(
      ofAnotherPlugin
    );
  });

  it("is the option of the plugin when both are given", () => {
    const payload = payloadAfter([offeringTemplates, visualEditing]);

    expect(blockTemplatesOf(payload, ofTheOption)).toBe(ofTheOption);
  });

  it("is nothing for a project without a provider, or with something else under the key", () => {
    expect(blockTemplatesOf(payloadAfter([visualEditing]), undefined)).toBeNull();
    expect(
      blockTemplatesOf(payloadAfter([visualEditing, withSomethingElse]), undefined)
    ).toBeNull();
    expect(blockTemplatesOf({ config: {} } as unknown as Payload, undefined)).toBeNull();
  });

  it("keeps what visual editing itself holds under custom beside it", () => {
    const { config } = payloadAfter([offeringTemplates, visualEditing]);

    expect(Object.keys(config.custom ?? {}).length).toBeGreaterThan(1);
  });
});

describe("a template a provider gives", () => {
  const TEMPLATE = { blockType: "hero", data: { title: "Hi" }, id: "t-1", label: "Hero" };

  it("is read with its picture when it has one", () => {
    expect(
      readBlockTemplate({ ...TEMPLATE, imageAltText: "A hero", imageURL: "/hero.png" })
    ).toEqual({
      ...TEMPLATE,
      imageAltText: "A hero",
      imageURL: "/hero.png",
    });
  });

  it("is named by its id when it has no label", () => {
    expect(readBlockTemplate({ ...TEMPLATE, label: "" })?.label).toBe("t-1");
  });

  it.each([
    ["no id", { ...TEMPLATE, id: "" }],
    ["a number as its id", { ...TEMPLATE, id: 7 }],
    ["no block type", { ...TEMPLATE, blockType: undefined }],
    ["data that is no object", { ...TEMPLATE, data: [1] }],
    ["nothing", null],
  ])("is not read with %s", (_name, template) => {
    expect(readBlockTemplate(template)).toBeNull();
  });
});

describe("the blocks of the field at a path", () => {
  const QUOTE = { fields: [{ name: "quote", type: "text" }], slug: "quote" };
  const FIELDS = [
    { name: "title", type: "text" },
    {
      tabs: [
        {
          fields: [
            {
              blockReferences: ["quote"],
              blocks: [
                { fields: [{ name: "title", type: "text" }], slug: "hero" },
                {
                  fields: [
                    {
                      blocks: [{ fields: [], slug: "card" }],
                      name: "cards",
                      type: "blocks",
                    },
                    { fields: [{ name: "label", type: "text" }], name: "links", type: "array" },
                  ],
                  slug: "grid",
                },
              ],
              name: "layout",
              type: "blocks",
            },
          ],
          label: "Content",
        },
      ],
      type: "tabs",
    },
    {
      fields: [{ blocks: [{ fields: [], slug: "banner" }], name: "aside", type: "blocks" }],
      name: "meta",
      type: "group",
    },
  ];

  const slugsAt = (path: string) => blockSlugsAt(FIELDS, path, { quote: QUOTE });

  it("are the blocks it declares and the ones it refers to by slug", () => {
    expect(slugsAt("layout")).toEqual(["quote", "hero", "grid"]);
  });

  it("are found through a group and inside the block of a row, whichever row the index names", () => {
    expect(slugsAt("meta.aside")).toEqual(["banner"]);
    expect(slugsAt("layout.0.cards")).toEqual(["card"]);
    expect(slugsAt("layout.7.cards")).toEqual(["card"]);
  });

  it("are none for an array, a field of another type, a path that names no index or no field", () => {
    expect(slugsAt("layout.0.links")).toEqual([]);
    expect(slugsAt("title")).toEqual([]);
    expect(slugsAt("layout.cards")).toEqual([]);
    expect(slugsAt("missing")).toEqual([]);
  });
});
