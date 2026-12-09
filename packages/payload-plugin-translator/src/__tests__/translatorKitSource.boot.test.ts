import { describe, expect, it, vi } from "vitest";
import type { Block, CollectionConfig, Config, Field } from "payload";

import { translatorPlugin, type TranslatorPluginConfig } from "../plugin.js";
import { createSyncRunner } from "../server/modules/task-runner/sync-runner/index.js";
import { RowLinkClashError } from "../server/modules/row-links/errors/RowLinkClashError.js";

const boot = async (managed: CollectionConfig[], blocks: Block[] = []) => {
  return await translatorPlugin({
    collections: managed,
    translationProvider: { translate: vi.fn() },
    runner: createSyncRunner(),
    access: {
      translate: () => true,
      translateInBulk: () => true,
      publish: () => true,
      manageJobs: () => true,
    },
    modules: [],
    components: [],
  } satisfies TranslatorPluginConfig)({
    collections: managed,
    blocks,
    localization: { defaultLocale: "en", locales: ["en", "de"] },
  } as unknown as Config);
};

const pages = (fields: Field[]): CollectionConfig => {
  return {
    slug: "pages",
    fields: [{ name: "title", type: "text", localized: true }, ...fields],
  };
};

const failure = async (managed: CollectionConfig[], blocks?: Block[]) => {
  return await boot(managed, blocks)
    .then(() => null)
    .catch((error: unknown) => error);
};

describe("translatorKitSource — the boot refuses a host field in the link's column", () => {
  it("refuses `translator_kit_source` in a per-locale block, naming the collection", async () => {
    const error = await failure([
      pages([
        {
          name: "sections",
          type: "blocks",
          localized: true,
          blocks: [{ slug: "hero", fields: [{ name: "translator_kit_source", type: "text" }] }],
        },
      ]),
    ]);

    expect(error).toBeInstanceOf(RowLinkClashError);
    expect(error).toMatchObject({ message: expect.stringContaining('"pages"') });
    expect(error).toMatchObject({ message: expect.stringContaining("translator_kit_source") });
  });

  it("refuses `translatorKitSource` hidden inside a row of a per-locale array", async () => {
    const error = await failure([
      pages([
        {
          name: "items",
          type: "array",
          localized: true,
          fields: [{ type: "row", fields: [{ name: "translatorKitSource", type: "text" }] }],
        },
      ]),
    ]);

    expect(error).toBeInstanceOf(RowLinkClashError);
    expect(error).toMatchObject({ message: expect.stringContaining('"pages"') });
  });

  it("refuses it in a config-level block a per-locale list references", async () => {
    const error = await failure(
      [
        pages([
          {
            name: "sections",
            type: "blocks",
            localized: true,
            blocks: [],
            blockReferences: ["hero"],
          },
        ]),
      ],
      [{ slug: "hero", fields: [{ name: "translator_kit_source", type: "text" }] }]
    );

    expect(error).toBeInstanceOf(RowLinkClashError);
  });

  it("accepts the same name in a shared row, which carries no link", async () => {
    const error = await failure([
      pages([
        { name: "items", type: "array", fields: [{ name: "translator_kit_source", type: "text" }] },
      ]),
    ]);

    expect(error).toBeNull();
  });

  it("boots a managed collection with per-locale rows and adds the link", async () => {
    const config = await boot([
      pages([
        {
          name: "items",
          type: "array",
          localized: true,
          fields: [{ name: "label", type: "text" }],
        },
      ]),
    ]);

    const items = config.collections?.[0]?.fields.find(
      (field) => "name" in field && field.name === "items"
    );
    const rowFields = items && "fields" in items ? items.fields : [];
    expect(rowFields.map((field) => ("name" in field ? field.name : null))).toContain(
      "translatorKitSource"
    );
  });
});
