import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { sqliteAdapter } from "@payloadcms/db-sqlite";
import { multiTenantPlugin } from "@payloadcms/plugin-multi-tenant";
import { buildConfig, type CollectionConfig, type Config, type UIField } from "payload";
import { describe, expect, it } from "vitest";

import type { PageTemplatesOptions } from "../../src";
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

const withPages: Partial<Config> = {
  collections: [
    { slug: "users", auth: true, fields: [] },
    { slug: "media", upload: true, fields: [] },
    { slug: "tenants", fields: [{ name: "name", type: "text" }] },
    {
      slug: "pages",
      fields: [{ name: "layout", type: "blocks", blocks: [{ slug: "hero", fields: [] }] }],
    },
  ],
};

const pageTemplates: PageTemplatesOptions = { collections: ["pages"] };

const withPageTemplates = { access: policy.plugins["presets-plugin"], pageTemplates };

const pageTemplatesFieldsNamed = async (name: string, extra: Partial<Config>) => {
  const config = await configWith(withPageTemplates, extra);
  const collection = config.collections.find(
    ({ slug }) => slug === "page-templates"
  ) as CollectionConfig;
  return collection.fields.filter((field) => "name" in field && field.name === name);
};

const multiTenant = multiTenantPlugin({ collections: { pages: {}, "page-templates": {} } });

const onCreateFieldOf = (collection: CollectionConfig | undefined) =>
  collection?.fields.find(
    (field): field is UIField => field.type === "ui" && field.name === "pageTemplateOnCreate"
  );

const presetsWithPageTemplates = presetsPlugin(
  withPageTemplates as Parameters<typeof presetsPlugin>[0]
);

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
        withPages
      )
    ).rejects.toThrow(/pageTemplates\.overrides\.access is not accepted/u);
  });

  it("add no page templates collection without the option", async () => {
    const config = await configWith({ access: policy.plugins["presets-plugin"] });
    expect(config.collections.some(({ slug }) => slug === "page-templates")).toBe(false);
  });

  it("leave the page templates tenant to multi-tenant registered after presets", async () => {
    const fields = await pageTemplatesFieldsNamed("tenant", {
      ...withPages,
      plugins: [presetsWithPageTemplates, multiTenant],
    });
    expect(fields).toHaveLength(1);
  });

  it("add no tenant of its own to page templates", async () => {
    const tenantedPages: Partial<Config> = {
      collections: [
        ...(withPages.collections ?? []).filter(({ slug }) => slug !== "pages"),
        {
          slug: "pages",
          fields: [
            { name: "tenant", type: "relationship", relationTo: "tenants" },
            { name: "layout", type: "blocks", blocks: [{ slug: "hero", fields: [] }] },
          ],
        },
      ],
    };
    expect(await pageTemplatesFieldsNamed("tenant", tenantedPages)).toHaveLength(0);
  });

  it("localize the page template name only when the config is localized", async () => {
    const localization = { locales: ["en", "es"], defaultLocale: "en" };
    const [unlocalized] = await pageTemplatesFieldsNamed("name", withPages);
    const [localized] = await pageTemplatesFieldsNamed("name", { ...withPages, localization });
    expect(unlocalized).not.toHaveProperty("localized", true);
    expect(localized).toHaveProperty("localized", true);
  });

  it("tell the create form applier the default locale of a localized config", async () => {
    const localization = { locales: ["en", "es"], defaultLocale: "es" };
    const config = await configWith(withPageTemplates, { ...withPages, localization });
    const pages = config.collections.find(({ slug }) => slug === "pages");

    expect(onCreateFieldOf(pages)?.admin?.components?.Field).toMatchObject({
      serverProps: { defaultLocale: "es" },
    });
  });

  it("hang the page template components on the chosen collections and pass their fields to the admin", async () => {
    const config = await configWith(withPageTemplates, withPages);
    const pages = config.collections.find(({ slug }) => slug === "pages");
    const media = config.collections.find(({ slug }) => slug === "media");

    expect(pages?.admin?.components?.edit?.editMenuItems).toContain(
      "@focus-reactive/payload-plugin-presets/client#SaveAsPageTemplate"
    );
    expect(pages?.admin?.components?.listMenuItems).toContain(
      "@focus-reactive/payload-plugin-presets/client#NewFromPageTemplate"
    );
    expect(onCreateFieldOf(pages)).toMatchObject({
      name: "pageTemplateOnCreate",
      type: "ui",
      admin: {
        disableBulkEdit: true,
        disableListColumn: true,
        components: {
          Field: {
            path: "@focus-reactive/payload-plugin-presets/rsc#ApplyPageTemplateOnCreate",
            serverProps: {
              templatesSlug: "page-templates",
              captured: [{ path: "layout", localizedAt: null, blockSlugs: ["hero"] }],
            },
          },
        },
      },
    });
    expect(media?.admin?.components).toEqual({});
    expect(onCreateFieldOf(media)).toBeUndefined();
    expect(config.admin?.custom?.presetsPlugin?.pageTemplates).toEqual({
      slug: "page-templates",
      collections: { pages: [{ path: "layout", localizedAt: null, blockSlugs: ["hero"] }] },
    });
  });

  it("resolve the page template components from a local package path", async () => {
    const config = await configWith(
      { ...withPageTemplates, packageName: "@/plugins/presets" },
      withPages
    );
    const pages = config.collections.find(({ slug }) => slug === "pages");

    expect(pages?.admin?.components?.edit?.editMenuItems).toContain(
      "@/plugins/presets/components/pageTemplates/SaveAsPageTemplate#SaveAsPageTemplate"
    );
    expect(pages?.admin?.components?.listMenuItems).toContain(
      "@/plugins/presets/components/pageTemplates/NewFromPageTemplate#NewFromPageTemplate"
    );
    expect(onCreateFieldOf(pages)?.admin?.components?.Field).toMatchObject({
      path: "@/plugins/presets/components/pageTemplates/ApplyPageTemplateOnCreate#ApplyPageTemplateOnCreate",
    });
  });

  it("keep the chosen collection's own menu items and controls", async () => {
    const pages: CollectionConfig = {
      slug: "pages",
      admin: {
        components: {
          listMenuItems: ["./OwnListItem#OwnListItem"],
          edit: {
            editMenuItems: ["./OwnEditItem#OwnEditItem"],
            beforeDocumentControls: ["./OwnControl#OwnControl"],
          },
        },
      },
      fields: [{ name: "layout", type: "blocks", blocks: [{ slug: "hero", fields: [] }] }],
    };
    const config = await configWith(withPageTemplates, {
      collections: [{ slug: "media", upload: true, fields: [] }, pages],
    });
    const wired = config.collections.find(({ slug }) => slug === "pages");

    expect(wired?.admin?.components?.listMenuItems).toEqual([
      "./OwnListItem#OwnListItem",
      "@focus-reactive/payload-plugin-presets/client#NewFromPageTemplate",
    ]);
    expect(wired?.admin?.components?.edit?.editMenuItems).toEqual([
      "./OwnEditItem#OwnEditItem",
      "@focus-reactive/payload-plugin-presets/client#SaveAsPageTemplate",
    ]);
    expect(wired?.admin?.components?.edit?.beforeDocumentControls).toEqual([
      "./OwnControl#OwnControl",
    ]);
    expect(pages.admin?.components?.listMenuItems).toEqual(["./OwnListItem#OwnListItem"]);
    expect(pages.admin?.components?.edit?.editMenuItems).toEqual(["./OwnEditItem#OwnEditItem"]);
    expect(pages.admin?.components?.edit?.beforeDocumentControls).toEqual([
      "./OwnControl#OwnControl",
    ]);
  });

  it("hang nothing on any collection without the page templates option", async () => {
    const config = await configWith({ access: policy.plugins["presets-plugin"] }, withPages);
    const pages = config.collections.find(({ slug }) => slug === "pages");

    expect(pages?.admin?.components?.listMenuItems).toBeUndefined();
    expect(pages?.admin?.components?.edit?.editMenuItems).toBeUndefined();
    expect(onCreateFieldOf(pages)).toBeUndefined();
    expect(config.admin?.custom?.presetsPlugin).not.toHaveProperty("pageTemplates");
  });
});
