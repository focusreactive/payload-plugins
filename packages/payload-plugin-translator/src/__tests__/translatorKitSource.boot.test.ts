import { describe, expect, it, vi } from "vitest";
import type { Block, CollectionConfig, Config, Field, GlobalConfig } from "payload";

import { translatorPlugin, type TranslatorPluginConfig } from "../plugin.js";
import { createSyncRunner } from "../server/modules/task-runner/sync-runner/index.js";
import { RowLinkClashError } from "../server/modules/row-links/errors/RowLinkClashError.js";

const boot = async (managed: CollectionConfig[], blocks: Block[] = []) => {
  return await translatorPlugin({
    collections: managed,
    translationProvider: { translate: vi.fn() },
    runner: createSyncRunner(),
    access: { translate: () => true },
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

const bootGlobal = async (global: GlobalConfig, blocks: Block[] = []) => {
  return await translatorPlugin({
    collections: [],
    globals: [global],
    translationProvider: { translate: vi.fn() },
    runner: createSyncRunner(),
    access: { translate: () => true },
    modules: [],
    components: [],
  } satisfies TranslatorPluginConfig)({
    collections: [],
    globals: [global],
    blocks,
    localization: { defaultLocale: "en", locales: ["en", "de"] },
  } as unknown as Config);
};

const header = (fields: Field[]): GlobalConfig => {
  return { slug: "header", fields };
};

const fieldNamed = (fields: Field[], name: string) => {
  return fields.find((field) => "name" in field && field.name === name);
};

const namesIn = (field: Field | undefined): (string | null)[] => {
  const rows = field && "fields" in field ? field.fields : [];
  return rows.map((one) => ("name" in one ? one.name : null));
};

describe("translatorKitSource — on a managed global", () => {
  it("adds the link to the rows of a per-locale array", async () => {
    const config = await bootGlobal(
      header([
        {
          name: "nav",
          type: "array",
          localized: true,
          fields: [{ name: "label", type: "text" }],
        },
      ])
    );

    expect(namesIn(fieldNamed(config.globals?.[0]?.fields ?? [], "nav"))).toContain(
      "translatorKitSource"
    );
  });

  it("adds the link to a block a per-locale list references by slug", async () => {
    const hero: Block = { slug: "hero", fields: [{ name: "title", type: "text" }] };
    const config = await bootGlobal(
      header([
        {
          name: "sections",
          type: "blocks",
          localized: true,
          blocks: [],
          blockReferences: ["hero"],
        },
      ]),
      [hero]
    );

    expect(hero.fields.map((field) => ("name" in field ? field.name : null))).toContain(
      "translatorKitSource"
    );
    expect(config.globals).toHaveLength(1);
  });

  it("refuses a host field in the link's column, naming the global", async () => {
    const error = await bootGlobal(
      header([
        {
          name: "nav",
          type: "array",
          localized: true,
          fields: [{ name: "translator_kit_source", type: "text" }],
        },
      ])
    )
      .then(() => null)
      .catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(RowLinkClashError);
    expect(error).toMatchObject({ kind: "global", slug: "header" });
    expect(error).toMatchObject({ message: expect.stringContaining('global "header"') });
  });
});
