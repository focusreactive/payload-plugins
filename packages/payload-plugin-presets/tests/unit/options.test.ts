import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { sqliteAdapter } from "@payloadcms/db-sqlite";
import { buildConfig, type CollectionConfig, type Config, type Field } from "payload";
import { describe, expect, it } from "vitest";

import { presetsPlugin } from "../../src/plugin";
import { policy } from "../support/fixture";

const configWith = (options: unknown, extra: Partial<Config> = {}) =>
  buildConfig({
    secret: "presets-config-secret",
    telemetry: false,
    typescript: { autoGenerate: false },
    db: sqliteAdapter({ client: { url: "file::memory:" } }),
    collections: [{ slug: "media", upload: true, fields: [] }],
    plugins: [presetsPlugin(options as Parameters<typeof presetsPlugin>[0])],
    ...extra,
  });

const pagesWith = (fields: Field[]): Partial<Config> => ({
  collections: [
    { slug: "media", upload: true, fields: [] },
    { slug: "tenants", fields: [{ name: "name", type: "text" }] },
    {
      slug: "pages",
      fields: [
        ...fields,
        { name: "layout", type: "blocks", blocks: [{ slug: "hero", fields: [] }] },
      ],
    },
  ],
});

const withPageTemplates = {
  access: policy.plugins["presets-plugin"],
  pageTemplates: { collections: ["pages"] },
};

const pageTemplatesFieldOf = async (name: string, extra: Partial<Config>) => {
  const config = await configWith(withPageTemplates, extra);
  const collection = config.collections.find(
    ({ slug }) => slug === "page-templates"
  ) as CollectionConfig;
  return collection.fields.find((field) => "name" in field && field.name === name);
};

describe("the plugin's options", () => {
  it("require access", async () => {
    await expect(configWith({})).rejects.toThrow(/"access" option is required/u);
  });

  it("refuse access overrides on the presets collection", async () => {
    await expect(
      configWith({
        overrides: { access: { create: () => true } },
        access: policy.plugins["presets-plugin"],
      })
    ).rejects.toThrow(/overrides\.access is not accepted/u);
  });

  it("leave the collection's access to the policy, which must name it", async () => {
    const { presets: _, ...collections } = policy.collections;
    const config = await configWith({ access: policy.plugins["presets-plugin"] });

    await expect(withAccessPolicy({ ...policy, collections }, config)).rejects.toThrow(
      /collections\.presets: no entry in the policy/u
    );
  });

  it("refuse a page templates collection that does not exist", async () => {
    await expect(
      configWith({
        access: policy.plugins["presets-plugin"],
        pageTemplates: { collections: ["nope"] },
      })
    ).rejects.toThrow(/pageTemplates\.collections: no collection "nope"/u);
  });

  it("refuse access overrides on the page templates collection", async () => {
    await expect(
      configWith(
        {
          ...withPageTemplates,
          pageTemplates: { collections: ["pages"], overrides: { access: { read: () => true } } },
        },
        pagesWith([])
      )
    ).rejects.toThrow(/pageTemplates\.overrides\.access is not accepted/u);
  });

  it("add no page templates collection without the option", async () => {
    const config = await configWith({ access: policy.plugins["presets-plugin"] });
    expect(config.collections.some(({ slug }) => slug === "page-templates")).toBe(false);
  });

  it("relate page templates to the tenant of the collections they capture", async () => {
    const tenantField = { name: "tenant", type: "relationship", relationTo: "tenants" } as const;
    expect(await pageTemplatesFieldOf("tenant", pagesWith([tenantField]))).toMatchObject({
      type: "relationship",
      relationTo: "tenants",
      admin: { position: "sidebar" },
    });
  });

  it("add no tenant to page templates when the captured collections have none", async () => {
    expect(await pageTemplatesFieldOf("tenant", pagesWith([]))).toBeUndefined();
  });

  it("localize the page template name only when the config is localized", async () => {
    const localization = { locales: ["en", "es"], defaultLocale: "en" };
    expect(await pageTemplatesFieldOf("name", pagesWith([]))).not.toHaveProperty("localized", true);
    expect(await pageTemplatesFieldOf("name", { ...pagesWith([]), localization })).toHaveProperty(
      "localized",
      true
    );
  });
});
