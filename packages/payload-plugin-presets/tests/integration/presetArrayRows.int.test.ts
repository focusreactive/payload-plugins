import {
  anyone,
  defineAccessPolicy,
  nobody,
  withAccessPolicy,
} from "@focus-reactive/payload-plugin-guard";
import { sqliteAdapter } from "@payloadcms/db-sqlite";
import { fieldSchemasToFormState } from "@payloadcms/ui/forms/fieldSchemasToFormState";
import { buildFieldSchemaMap } from "@payloadcms/ui/utilities/buildFieldSchemaMap/index";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  type Block,
  type FormState,
  type Payload,
  type PayloadRequest,
  buildConfig,
  createLocalReq,
  getPayload,
} from "payload";
import { reduceFieldsToValues } from "payload/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { buildSubFieldStateFromPreset } from "../../src/components/utils";
import { presetsPlugin } from "../../src/plugin";

const START_TIMEOUT_MS = 60_000;

const PAGES = "pages";
const ITEMS_OF_THE_BLOCK = "layout.0.items";
const EXCLUDE_KEYS = ["id", "blockType", "blockName", "experiment"];
const EVERY_FIELD = { fields: true, update: true } as never;
const FIELD_REDUCER_OF_PAYLOAD = "../../forms/Form/fieldReducer.js";

const keyNumbersBlock: Block = {
  slug: "keyNumbers",
  fields: [
    {
      name: "items",
      type: "array",
      fields: [
        { name: "value", type: "text" },
        { name: "label", type: "text" },
      ],
    },
  ],
};

const fourItems = ["10", "20", "30", "40"].map((value) => ({ label: `Label ${value}`, value }));

const everyone = { create: anyone, read: anyone, update: anyone, delete: anyone };

const policy = defineAccessPolicy({
  collections: {
    media: everyone,
    pages: everyone,
    presets: everyone,
    users: { ...everyone, admin: anyone, unlock: anyone },
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-migrations": { create: nobody, delete: nobody, read: nobody, update: nobody },
    "payload-preferences": "payload-default",
  },
  globals: {},
  jobs: { cancel: nobody, queue: nobody, run: nobody },
  plugins: { "presets-plugin": {} },
});

type FieldReducer = (state: FormState, action: object) => FormState;

const loadFieldReducer = async (): Promise<FieldReducer> => {
  const entryOfTheUi = createRequire(import.meta.url).resolve("@payloadcms/ui");
  const reducerFile = path.resolve(path.dirname(entryOfTheUi), FIELD_REDUCER_OF_PAYLOAD);
  const loaded = (await import(pathToFileURL(reducerFile).href)) as { fieldReducer: FieldReducer };
  return loaded.fieldReducer;
};

const sentToTheServer = (formState: FormState): FormState => structuredClone(formState);

const rowIdsOf = (formState: FormState, formPath: string) =>
  (formState[formPath]?.rows ?? []).map(({ id }) => id);

describe("a preset of a block with array rows added to the form", () => {
  let payload: Payload;
  let req: PayloadRequest;
  let fieldReducer: FieldReducer;
  let presetBlock: Record<string, unknown>;

  const formStateOf = (data: Record<string, unknown>, previousFormState?: FormState) => {
    const { fieldSchemaMap } = buildFieldSchemaMap({
      collectionSlug: PAGES,
      config: payload.config,
      i18n: req.i18n,
    });
    return fieldSchemasToFormState({
      collectionSlug: PAGES,
      data,
      fields: payload.collections[PAGES]?.config.fields ?? [],
      fieldSchemaMap,
      mockRSCs: true,
      operation: "update",
      permissions: EVERY_FIELD,
      preferences: { fields: {} },
      previousFormState,
      renderAllFields: !previousFormState,
      req,
      schemaPath: PAGES,
      skipValidation: true,
    });
  };

  const answerToTheChangeOf = (formState: FormState) =>
    formStateOf(reduceFieldsToValues(sentToTheServer(formState), true), sentToTheServer(formState));

  const answerToTheAutosaveOf = async (formState: FormState) => {
    const page = await payload.create({ collection: PAGES, data: {} });
    const saved = await payload.update({
      collection: PAGES,
      data: reduceFieldsToValues(sentToTheServer(formState), true),
      depth: 0,
      id: page.id,
    });
    return formStateOf(saved as Record<string, unknown>, sentToTheServer(formState));
  };

  const formWithThePresetAdded = async () => {
    const emptyForm = await formStateOf({});
    return fieldReducer(emptyForm, {
      blockType: keyNumbersBlock.slug,
      path: "layout",
      rowIndex: 0,
      subFieldState: buildSubFieldStateFromPreset(presetBlock, EXCLUDE_KEYS),
      type: "ADD_ROW",
    });
  };

  beforeAll(async () => {
    const config = await withAccessPolicy(
      policy,
      buildConfig({
        collections: [
          {
            slug: PAGES,
            fields: [{ name: "layout", type: "blocks", blocks: [keyNumbersBlock] }],
          },
          { slug: "media", fields: [], upload: { disableLocalStorage: true } },
          { slug: "users", auth: true, fields: [] },
        ],
        db: sqliteAdapter({ client: { url: ":memory:" } }),
        plugins: [presetsPlugin({ access: policy.plugins["presets-plugin"] })],
        secret: "presets-array-rows-test",
        telemetry: false,
        typescript: { autoGenerate: false },
      })
    );
    payload = await getPayload({ config });
    req = await createLocalReq({}, payload);
    fieldReducer = await loadFieldReducer();

    const preset = await payload.create({
      collection: "presets",
      data: {
        name: "Key numbers",
        presetBlock: [{ blockType: keyNumbersBlock.slug, items: fourItems }],
      } as never,
      depth: 0,
    });
    presetBlock = (preset as unknown as { presetBlock: Record<string, unknown>[] })
      .presetBlock[0] as Record<string, unknown>;
  }, START_TIMEOUT_MS);

  afterAll(async () => {
    await payload.db.destroy?.();
  });

  it("keeps its rows once when the server answers the change and the autosave of the same form", async () => {
    const added = await formWithThePresetAdded();
    const answerToTheChange = await answerToTheChangeOf(added);
    const answerToTheAutosave = await answerToTheAutosaveOf(added);

    const afterTheChange = fieldReducer(added, {
      prevStateRef: { current: added },
      serverState: answerToTheChange,
      type: "MERGE_SERVER_STATE",
    });
    const afterTheAutosave = fieldReducer(afterTheChange, {
      acceptValues: { overrideLocalChanges: false },
      prevStateRef: { current: afterTheChange },
      serverState: answerToTheAutosave,
      type: "MERGE_SERVER_STATE",
    });

    expect(rowIdsOf(afterTheChange, ITEMS_OF_THE_BLOCK)).toHaveLength(fourItems.length);
    expect(rowIdsOf(afterTheAutosave, ITEMS_OF_THE_BLOCK)).toEqual(
      rowIdsOf(afterTheChange, ITEMS_OF_THE_BLOCK)
    );
  });

  it("gives the rows of every added copy their own ids", () => {
    const idsOfTheItemsIn = (subFieldState: Record<string, { value?: unknown }>) =>
      ((subFieldState.items?.value ?? []) as { id: string }[]).map(({ id }) => id);

    const first = idsOfTheItemsIn(buildSubFieldStateFromPreset(presetBlock, EXCLUDE_KEYS));
    const second = idsOfTheItemsIn(buildSubFieldStateFromPreset(presetBlock, EXCLUDE_KEYS));
    const idsStoredInThePreset = (presetBlock.items as { id: string }[]).map(({ id }) => id);

    expect(new Set([...first, ...second, ...idsStoredInThePreset]).size).toBe(fourItems.length * 3);
  });
});
