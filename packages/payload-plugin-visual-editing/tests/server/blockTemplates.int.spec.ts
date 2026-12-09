import type { Config, Payload, PayloadRequest, Plugin } from "payload";

import { describe, expect, it } from "vitest";

import type { BlockTemplates } from "../../src/index";

import { visualEditingPlugin } from "../../src/index";
import {
  blockTemplatesOf,
  offeredTemplates,
  readBlockTemplate,
} from "../../src/server/rowTemplates/blockTemplates";
import { isFromTheOriginOfTheServer } from "../../src/server/requestOrigin";
import { capabilitiesOfTheUsers } from "../support/accessPolicy";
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

const payloadAfter = async (plugins: Plugin[]): Promise<Payload> => {
  let config = BASE_CONFIG;
  for (const plugin of plugins) config = (await plugin(config)) as Config;
  return { config } as unknown as Payload;
};

const visualEditing = visualEditingPlugin({
  access: capabilitiesOfTheUsers(),
  inlineEditing: true,
  instantPreview: true,
});

describe("where the templates of a project come from", () => {
  it("is the custom key of the config, whether its plugin runs before or after visual editing", async () => {
    expect(
      blockTemplatesOf(await payloadAfter([offeringTemplates, visualEditing]), undefined)
    ).toBe(ofAnotherPlugin);
    expect(
      blockTemplatesOf(await payloadAfter([visualEditing, offeringTemplates]), undefined)
    ).toBe(ofAnotherPlugin);
  });

  it("is the option of the plugin when both are given", async () => {
    const payload = await payloadAfter([offeringTemplates, visualEditing]);

    expect(blockTemplatesOf(payload, ofTheOption)).toBe(ofTheOption);
  });

  it("is nothing for a project without a provider, or with something else under the key", async () => {
    expect(blockTemplatesOf(await payloadAfter([visualEditing]), undefined)).toBeNull();
    expect(
      blockTemplatesOf(await payloadAfter([visualEditing, withSomethingElse]), undefined)
    ).toBeNull();
    expect(blockTemplatesOf({ config: {} } as unknown as Payload, undefined)).toBeNull();
  });

  it("keeps what visual editing itself holds under custom beside it", async () => {
    const { config } = await payloadAfter([offeringTemplates, visualEditing]);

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

describe("the picture of a template", () => {
  const TEMPLATE = { blockType: "hero", data: {}, id: "t-1", label: "Hero" };

  const requestTo = (origin: string, serverURL = "") =>
    ({ origin, payload: { config: { serverURL } } }) as unknown as PayloadRequest;

  const pictureFor = (imageURL: string, req: PayloadRequest) =>
    offeredTemplates([{ ...TEMPLATE, imageURL }], ["hero"], req)[0]?.imageURL;

  it("is addressed on the origin the request came to, so a page of another origin loads it", () => {
    const req = requestTo("https://cms.example.com");

    expect(pictureFor("/api/media/file/hero.png", req)).toBe(
      "https://cms.example.com/api/media/file/hero.png"
    );
  });

  it("is addressed on the server URL of the project when it has one", () => {
    const req = requestTo("http://localhost:3000", "https://cms.example.com");

    expect(pictureFor("/api/media/file/hero.png", req)).toBe(
      "https://cms.example.com/api/media/file/hero.png"
    );
  });

  it("keeps an address that names its origin, such as one of a storage", () => {
    const req = requestTo("https://cms.example.com");

    expect(pictureFor("https://cdn.example.com/hero.png", req)).toBe(
      "https://cdn.example.com/hero.png"
    );
  });

  it("is left as given when the request names no origin to resolve it on", () => {
    expect(pictureFor("/hero.png", requestTo(""))).toBe("/hero.png");
  });
});

describe("a request from the origin of the server", () => {
  const requestWith = (headers: Record<string, string>, serverURL = "") =>
    ({ headers: new Headers(headers), payload: { config: { serverURL } } }) as PayloadRequest;

  it("is one the browser calls same-origin, whatever else it says", () => {
    expect(isFromTheOriginOfTheServer(requestWith({ "Sec-Fetch-Site": "same-origin" }))).toBe(true);
    expect(
      isFromTheOriginOfTheServer(
        requestWith({
          Host: "cms.example.com",
          Origin: "https://cms.example.com",
          "Sec-Fetch-Site": "cross-site",
        })
      )
    ).toBe(false);
  });

  it("is, for a browser that does not say, one whose origin is the scheme and the host it was sent to", () => {
    const from = (origin: string, host = "cms.example.com", protocol = "https:") =>
      isFromTheOriginOfTheServer({
        ...requestWith({ Host: host, Origin: origin }),
        protocol,
      } as PayloadRequest);

    expect(from("https://cms.example.com")).toBe(true);
    expect(from("http://localhost:3000", "localhost:3000", "http:")).toBe(true);
    expect(from("http://cms.example.com")).toBe(false);
    expect(from("https://www.example.com")).toBe(false);
    expect(from("https://cms.example.com.evil.test")).toBe(false);
    expect(from("null")).toBe(false);
  });

  it("takes the scheme a proxy says the request came by before the one it reached the server by", () => {
    const behindAProxy = {
      ...requestWith({
        Host: "cms.example.com",
        Origin: "https://cms.example.com",
        "X-Forwarded-Proto": "https",
      }),
      protocol: "http:",
    } as PayloadRequest;

    expect(isFromTheOriginOfTheServer(behindAProxy)).toBe(true);
  });

  it("is one whose origin is the server URL of the project, when it has one, not the host a proxy passed", () => {
    const from = (origin: string) =>
      isFromTheOriginOfTheServer(
        requestWith({ Host: "internal:3000", Origin: origin }, "https://cms.example.com")
      );

    expect(from("https://cms.example.com")).toBe(true);
    expect(from("http://cms.example.com")).toBe(false);
    expect(from("http://internal:3000")).toBe(false);
  });

  it("is not one that names no origin", () => {
    expect(isFromTheOriginOfTheServer(requestWith({ Host: "cms.example.com" }))).toBe(false);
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
