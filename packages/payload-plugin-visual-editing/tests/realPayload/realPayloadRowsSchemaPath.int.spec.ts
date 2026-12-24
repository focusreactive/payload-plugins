import {
  type Block,
  type CollectionConfig,
  type FormState,
  type Payload,
  type PayloadRequest,
  createLocalReq,
} from "payload";

import { fieldSchemasToFormState } from "@payloadcms/ui/forms/fieldSchemasToFormState";
import { buildFieldSchemaMap } from "@payloadcms/ui/utilities/buildFieldSchemaMap/index";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { SchemaField } from "../../src/shared/editableSchema/schemaOfFields";

import { rowsFieldConfigAt } from "../../src/admin/inlineEditing/rowsFieldConfig";

import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";

const SITES = "sites";

const cardBlock: Block = { slug: "card", fields: [{ name: "title", type: "text" }] };

const statsBlock: Block = {
  slug: "stats",
  fields: [
    { name: "title", type: "text" },
    {
      type: "row",
      fields: [{ name: "figures", type: "array", fields: [{ name: "value", type: "text" }] }],
    },
    {
      type: "collapsible",
      label: "More",
      fields: [{ name: "cards", type: "blocks", blocks: [cardBlock] }],
    },
  ],
};

const sites: CollectionConfig = {
  slug: SITES,
  fields: [
    { name: "title", type: "text" },
    { name: "flat", type: "blocks", blocks: [statsBlock] },
    {
      type: "tabs",
      tabs: [
        {
          label: "Content",
          fields: [
            { type: "row", fields: [{ name: "kicker", type: "text" }] },
            { name: "blocks", type: "blocks", blocks: [statsBlock, cardBlock] },
            { name: "referred", type: "blocks", blockReferences: ["quote"], blocks: [] },
          ],
        },
        {
          name: "meta",
          fields: [{ name: "badges", type: "blocks", blocks: [cardBlock] }],
        },
      ],
    },
    {
      name: "aside",
      type: "group",
      fields: [
        {
          type: "collapsible",
          label: "Boxes",
          fields: [{ name: "boxes", type: "blocks", blocks: [cardBlock] }],
        },
      ],
    },
    {
      type: "group",
      label: "Without a name",
      fields: [{ name: "loose", type: "blocks", blocks: [cardBlock] }],
    },
  ],
};

const rowsOf = (...blockTypes: string[]) => ({
  rows: blockTypes.map((blockType, position) => ({ blockType, id: `row-${position}` })),
  value: blockTypes.length,
});

const FORM_STATE: FormState = {
  "aside.boxes": rowsOf(),
  blocks: rowsOf("card", "stats"),
  "blocks.1.cards": rowsOf("card"),
  "blocks.1.figures": { rows: [{ id: "figure" }], value: 1 },
  flat: rowsOf("stats"),
  loose: rowsOf(),
  "meta.badges": rowsOf(),
  referred: rowsOf(),
};

describe("the schema path of a field of rows, against the schema map Payload builds", () => {
  let payload: Payload;
  let req: PayloadRequest;
  let schemaMap: ReturnType<typeof buildFieldSchemaMap>["fieldSchemaMap"];

  const configAt = (formPath: string) =>
    rowsFieldConfigAt(
      {
        fields: payload.collections[SITES]?.config.fields as unknown as SchemaField[],
        slug: SITES,
      },
      formPath,
      FORM_STATE,
      Object.fromEntries((payload.config.blocks ?? []).map((block) => [block.slug, block])) as never
    );

  beforeAll(async () => {
    payload = await startRealPayload({ collections: [sites], name: "rows-schema-path" });
    req = await createLocalReq({ locale: "en" }, payload);
    schemaMap = buildFieldSchemaMap({
      collectionSlug: SITES,
      config: payload.config,
      i18n: req.i18n,
    }).fieldSchemaMap;
  }, START_TIMEOUT_MS);

  afterAll(async () => {
    await payload.db.destroy?.();
  });

  it.each([
    ["at the top of the document", "flat", "stats"],
    ["in a tab without a name, after a row of fields", "blocks", "stats"],
    ["in a tab without a name, for its second block", "blocks", "card"],
    ["in a tab without a name, with a block the field refers to by its slug", "referred", "quote"],
    ["in a tab with a name", "meta.badges", "card"],
    ["in a group, inside a collapsible", "aside.boxes", "card"],
    ["in a group without a name", "loose", "card"],
    ["in a block of another blocks field, inside a collapsible", "blocks.1.cards", "card"],
  ])("is the one Payload keeps the field under: %s", (_name, formPath, blockSlug) => {
    const config = configAt(formPath);

    expect(config).not.toBeNull();
    const ofTheField = schemaMap.get(String(config?.schemaPath));
    const ofTheBlock = schemaMap.get(`${config?.schemaPath}.${blockSlug}`);
    expect(ofTheField).toMatchObject({ name: formPath.split(".").at(-1), type: "blocks" });
    expect(ofTheBlock).toMatchObject({ slug: blockSlug });
  });

  it("is the one of an array in a row of fields of a block", () => {
    const config = configAt("blocks.1.figures");

    expect(schemaMap.get(String(config?.schemaPath))).toMatchObject({
      name: "figures",
      type: "array",
    });
  });

  it("names the tabs and the tab by their place, as Payload does, not by the path of the form", () => {
    expect(configAt("flat")?.schemaPath).toBe("sites.flat");
    expect(configAt("blocks")?.schemaPath).toBe("sites._index-2-0.blocks");
    expect(configAt("meta.badges")?.schemaPath).toBe("sites._index-2.meta.badges");
    expect(configAt("blocks.1.cards")?.schemaPath).toBe(
      "sites._index-2-0.blocks.stats._index-2.cards"
    );
  });

  it("lets Payload build the state of a block of a field in a tab, which the path of the form does not", async () => {
    const build = (schemaPath: string) => {
      const found = schemaMap.get(schemaPath);
      if (!found || !("fields" in found)) throw new Error(`Could not find "${schemaPath}"`);
      return fieldSchemasToFormState({
        collectionSlug: SITES,
        data: { title: "Figures" },
        fields: found.fields,
        fieldSchemaMap: schemaMap,
        initialBlockData: { title: "Figures" },
        operation: "update",
        permissions: {},
        preferences: { fields: {} },
        renderAllFields: false,
        req,
        schemaPath,
        skipValidation: true,
      });
    };

    const built = await build(`${configAt("blocks")?.schemaPath}.stats`);

    expect(built.title).toMatchObject({ value: "Figures" });
    expect(() => build("sites.blocks.stats")).toThrow('Could not find "sites.blocks.stats"');
  });
});
