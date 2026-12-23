import { sqliteAdapter } from "@payloadcms/db-sqlite";
import { getSchemaMap } from "@payloadcms/ui/utilities/getSchemaMap";
import { buildConfig, createClientFields, type FormState } from "payload";
import { describe, expect, it } from "vitest";

import { fieldSchemaPathsOf } from "../../src/components/pageTemplates/fieldSchemaPaths";
import { applyRowsToForm, type RowsForm } from "../../src/components/pageTemplates/formRows";
import { askedTemplateOfCreateForm } from "../../src/pageTemplates/applyOnCreate";

const blocksNamed = (name: string) => ({
  name,
  type: "blocks" as const,
  blocks: [{ slug: "hero", fields: [{ name: "title", type: "text" as const }] }],
});

const pagesConfig = () =>
  buildConfig({
    secret: "presets-create-form-secret",
    telemetry: false,
    typescript: { autoGenerate: false },
    db: sqliteAdapter({ client: { url: "file::memory:" } }),
    collections: [
      {
        slug: "pages",
        fields: [
          { name: "title", type: "text" },
          { name: "slug", type: "text" },
          {
            type: "tabs",
            tabs: [
              { label: "Hero", fields: [blocksNamed("hero")] },
              {
                label: "Content",
                fields: [
                  { type: "row", fields: [{ name: "note", type: "text" }] },
                  blocksNamed("blocks"),
                ],
              },
              { name: "extra", fields: [blocksNamed("sections")] },
            ],
          },
          { name: "meta", type: "group", fields: [blocksNamed("layout")] },
          {
            type: "collapsible",
            label: "Footer",
            fields: [{ type: "row", fields: [blocksNamed("footer")] }],
          },
        ],
      },
    ],
  });

const PATHS = ["hero", "blocks", "extra.sections", "meta.layout", "footer"];

describe("fieldSchemaPathsOf", () => {
  it("finds the schema paths Payload gives the blocks fields of the client config", async () => {
    const config = await pagesConfig();
    const i18n = { t: (key: string) => key } as never;
    const pages = config.collections.find(({ slug }) => slug === "pages");
    const clientFields = createClientFields({
      defaultIDType: "number",
      fields: pages?.fields ?? [],
      i18n,
      importMap: {},
    });
    const schemaMap = getSchemaMap({ collectionSlug: "pages", config, i18n });

    const schemaPaths = fieldSchemaPathsOf("pages", clientFields, PATHS);

    expect(schemaPaths).toEqual({
      hero: "pages._index-2-0.hero",
      blocks: "pages._index-2-1.blocks",
      "extra.sections": "pages._index-2.extra.sections",
      "meta.layout": "pages.meta.layout",
      footer: "pages._index-4-0.footer",
    });
    for (const [path, schemaPath] of Object.entries(schemaPaths)) {
      expect(schemaMap.get(schemaPath)).toMatchObject({
        type: "blocks",
        name: path.split(".").at(-1),
      });
      expect(schemaMap.has(`${schemaPath}.hero`)).toBe(true);
    }
  });

  it("leaves out paths that are not in the fields", () => {
    expect(fieldSchemaPathsOf("pages", [blocksNamed("layout")], ["layout", "missing"])).toEqual({
      layout: "pages.layout",
    });
  });
});

const fakeForm = (rowCounts: Record<string, number>) => {
  const calls: string[] = [];
  const added: unknown[] = [];
  const form: RowsForm = {
    rowCount: (path) => {
      calls.push(`count ${path}`);
      return rowCounts[path] ?? 0;
    },
    removeFieldRow: ({ path, rowIndex }) => calls.push(`remove ${path} ${rowIndex}`),
    addFieldRow: (row) => {
      calls.push(`add ${row.path} ${row.rowIndex} ${row.blockType} ${row.schemaPath}`);
      added.push(row.subFieldState);
    },
  };
  return { form, calls, added };
};

const STATE: FormState = { title: { initialValue: "Hi", value: "Hi", valid: true } };

describe("applyRowsToForm", () => {
  it("builds every row first, then replaces the rows of each field in order", async () => {
    const { form, calls } = fakeForm({ hero: 1, blocks: 2 });
    const build = async (schemaPath: string) => {
      calls.push(`build ${schemaPath}`);
      return STATE;
    };

    await applyRowsToForm(
      form,
      build,
      { hero: [{ blockType: "hero" }], blocks: [{ blockType: "text" }, { blockType: "cards" }] },
      { hero: "pages._index-2-0.hero", blocks: "pages._index-2-1.blocks" }
    );

    expect(calls).toEqual([
      "build pages._index-2-0.hero.hero",
      "build pages._index-2-1.blocks.text",
      "build pages._index-2-1.blocks.cards",
      "count hero",
      "count blocks",
      "remove hero 0",
      "add hero 0 hero pages._index-2-0.hero",
      "remove blocks 1",
      "remove blocks 0",
      "add blocks 0 text pages._index-2-1.blocks",
      "add blocks 1 cards pages._index-2-1.blocks",
    ]);
  });

  it("touches nothing in the form when one row cannot be built", async () => {
    const { form, calls } = fakeForm({ blocks: 2 });
    const build = async (schemaPath: string) => {
      if (schemaPath.endsWith(".cards")) throw new Error("no state");
      return STATE;
    };

    await expect(
      applyRowsToForm(
        form,
        build,
        { blocks: [{ blockType: "text" }, { blockType: "cards" }] },
        { blocks: "pages.blocks" }
      )
    ).rejects.toThrow("no state");
    expect(calls.filter((call) => !call.startsWith("count"))).toEqual([]);
  });

  it("touches nothing in the form when a field has no schema path", async () => {
    const { form, calls } = fakeForm({ blocks: 1 });

    await expect(
      applyRowsToForm(form, async () => STATE, { blocks: [{ blockType: "text" }] }, {})
    ).rejects.toThrow(/blocks/u);
    expect(calls).toEqual([]);
  });

  it("puts the block name into the row state", async () => {
    const { form, added } = fakeForm({});

    await applyRowsToForm(
      form,
      async () => STATE,
      { blocks: [{ blockType: "text", blockName: "Intro" }, { blockType: "text" }] },
      { blocks: "pages.blocks" }
    );

    expect(added).toEqual([
      { ...STATE, blockName: { initialValue: "Intro", value: "Intro", valid: true } },
      STATE,
    ]);
  });
});

describe("askedTemplateOfCreateForm", () => {
  const req = (query: Record<string, unknown>, locale?: string) => ({ query, locale });

  it("reads the template of a new document", () => {
    expect(
      askedTemplateOfCreateForm({
        id: undefined,
        operation: "create",
        req: req({ pageTemplate: "5" }, "es"),
      })
    ).toBe("5");
  });

  it("asks for nothing on a saved document, without the parameter or for every locale", () => {
    const asked = [
      { id: 3, operation: "update" as const, req: req({ pageTemplate: "5" }) },
      { id: undefined, operation: "update" as const, req: req({ pageTemplate: "5" }) },
      { id: undefined, operation: "create" as const, req: req({}) },
      { id: undefined, operation: "create" as const, req: req({ pageTemplate: "" }) },
      { id: undefined, operation: "create" as const, req: req({ pageTemplate: ["5"] }) },
      { id: undefined, operation: "create" as const, req: req({ pageTemplate: "5" }, "all") },
    ].map(askedTemplateOfCreateForm);
    expect(asked).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
  });
});
