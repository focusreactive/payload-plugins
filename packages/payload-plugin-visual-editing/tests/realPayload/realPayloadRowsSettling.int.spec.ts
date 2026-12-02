import type { CollectionConfig, FormState, Payload, PayloadRequest } from "payload";

import { fieldSchemasToFormState } from "@payloadcms/ui/forms/fieldSchemasToFormState";
import { buildFieldSchemaMap } from "@payloadcms/ui/utilities/buildFieldSchemaMap/index";
import { createLocalReq } from "payload";
import { reduceFieldsToValues } from "payload/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { RowsForm } from "../../src/admin/inlineEditing/rowOperation";
import type { SchemaField } from "../../src/shared/editableSchema/schemaOfFields";
import type { PayloadForm } from "../support/payloadForm";

import { createRemovedRows } from "../../src/admin/inlineEditing/removedRows";
import { operateOnRows } from "../../src/admin/inlineEditing/rowOperation";

import { payloadFormOf, turnOf } from "../support/payloadForm";
import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";

const NOTES = "notes";

const DEFAULT_TEXT = "Default text";

const notes: CollectionConfig = {
  slug: NOTES,
  fields: [
    {
      name: "layout",
      type: "blocks",
      blocks: [
        {
          slug: "note",
          fields: [
            { defaultValue: DEFAULT_TEXT, name: "text", type: "text" },
            { defaultValue: "plain", name: "theme", type: "text" },
          ],
        },
      ],
    },
  ],
};

const EVERY_FIELD = { fields: true, update: true } as never;

const WAIT_FOR_THE_ANSWER_MS = 150;

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

const addedByTheServerIn = (answer: FormState) =>
  Object.entries(answer)
    .filter(([, { addedByServer }]) => addedByServer)
    .map(([path]) => path);

describe("a row removed while Payload still loads the row added before it", () => {
  let payload: Payload;
  let req: PayloadRequest;
  let noteId: number | string;
  let initial: FormState;
  let payloadForm: PayloadForm;
  let form: RowsForm;

  const answerOfTheServerFor = (sent: FormState, previous: FormState | undefined = sent) => {
    const { fieldSchemaMap } = buildFieldSchemaMap({
      collectionSlug: NOTES,
      config: payload.config,
      i18n: req.i18n,
    });
    return fieldSchemasToFormState({
      collectionSlug: NOTES,
      data: reduceFieldsToValues(sent, true),
      fields: payload.collections[NOTES]?.config.fields ?? [],
      fieldSchemaMap,
      id: noteId,
      operation: "update",
      permissions: {},
      preferences: { fields: {} },
      previousFormState: previous,
      renderAllFields: false,
      req,
      schemaPath: NOTES,
      skipValidation: true,
    });
  };

  const field = () => ({
    collectionSlug: NOTES,
    docId: String(noteId),
    kind: "collection" as const,
    locale: "en",
    path: "layout",
  });

  const addANote = async () => {
    payloadForm.settleByItself(false);
    const { newRowId } = await operateOnRows(
      form,
      field(),
      {
        beside: "first",
        blockType: "note",
        side: "after",
        type: "add",
      },
      turnOf()
    );
    return String(newRowId);
  };

  const textsOfTheRows = () =>
    payloadForm
      .rowIdsOf("layout")
      .map((_id, rowIndex) => payloadForm.valueAt(`layout.${rowIndex}.text`));

  beforeAll(async () => {
    payload = await startRealPayload({ collections: [notes], name: "rows-settling" });
    req = await createLocalReq({ locale: "en" }, payload);
    const note = await payload.create({
      collection: NOTES as never,
      data: {
        layout: [
          { blockType: "note", id: "first", text: "First", theme: "dark" },
          { blockType: "note", id: "second", text: "Second", theme: "dark" },
        ],
      } as never,
    });
    noteId = note.id;
    const saved = (await payload.findByID({
      collection: NOTES as never,
      depth: 0,
      id: noteId,
    })) as Record<string, unknown>;
    initial = await fieldSchemasToFormState({
      collectionSlug: NOTES,
      data: saved,
      fields: payload.collections[NOTES]?.config.fields ?? [],
      fieldSchemaMap: buildFieldSchemaMap({
        collectionSlug: NOTES,
        config: payload.config,
        i18n: req.i18n,
      }).fieldSchemaMap,
      id: noteId,
      operation: "update",
      permissions: {},
      preferences: { fields: {} },
      renderAllFields: true,
      req,
      schemaPath: NOTES,
      skipValidation: true,
    });
  }, START_TIMEOUT_MS);

  beforeEach(async () => {
    payloadForm = await payloadFormOf(initial);
    form = {
      actions: payloadForm.actions,
      document: { collectionSlug: NOTES, docId: String(noteId), kind: "collection" },
      hasSeveralLocales: false,
      entity: {
        fields: payload.collections[NOTES]?.config.fields as unknown as SchemaField[],
        slug: NOTES,
      },
      isDisabled: false,
      isSaving: () => false,
      languages: ["en"],
      permissions: EVERY_FIELD,
      readFormState: payloadForm.read,
      referencedBlocks: {},
      removedRows: createRemovedRows(),
      visibilityField: null,
    };
  });

  afterAll(async () => {
    await payload.db.destroy?.();
  });

  it("is told by Payload the defaults of the new row as fields the server added, at the path of that row", async () => {
    await addANote();

    const answer = await answerOfTheServerFor(payloadForm.read());

    expect(answer["layout.1.text"]).toMatchObject({ addedByServer: true, value: DEFAULT_TEXT });
    expect(answer.layout?.rows?.[1]).toMatchObject({ isLoading: false });
    expect(payloadForm.read().layout?.rows?.[1]).toMatchObject({ isLoading: true });
  });

  it("loses what the next row held in Payload's own form, which merges those defaults by their path", async () => {
    await addANote();
    const answer = await answerOfTheServerFor(payloadForm.read());

    payloadForm.actions.remove({ path: "layout", rowIndex: 1 });
    payloadForm.mergeFromTheServer(answer);

    expect(payloadForm.rowIdsOf("layout")).toEqual(["first", "second"]);
    expect(textsOfTheRows()).toEqual(["First", DEFAULT_TEXT]);
    expect(payloadForm.valueAt("layout.1.theme")).toBe("plain");
  });

  it("keeps every row as it was when the removal is asked of the admin, which waits for that answer first", async () => {
    const added = await addANote();
    const answer = await answerOfTheServerFor(payloadForm.read());

    const undone = operateOnRows(form, field(), { rowId: added, type: "remove" }, turnOf());
    await wait(WAIT_FOR_THE_ANSWER_MS);
    expect(payloadForm.rowIdsOf("layout")).toEqual(["first", added, "second"]);

    payloadForm.mergeFromTheServer(answer);

    expect(await undone).toMatchObject({ ok: true });
    expect(payloadForm.rowIdsOf("layout")).toEqual(["first", "second"]);
    expect(textsOfTheRows()).toEqual(["First", "Second"]);
    expect(payloadForm.valueAt("layout.1.theme")).toBe("dark");
  });

  it("is told nothing the server added once the form holds the new row whole, so later answers write over no row", async () => {
    await addANote();
    payloadForm.mergeFromTheServer(await answerOfTheServerFor(payloadForm.read()));

    const later = await answerOfTheServerFor(payloadForm.read());

    expect(Object.values(later).filter(({ addedByServer }) => addedByServer)).toEqual([]);
  });

  describe("with the state of the new row built by Payload before it is added", () => {
    const builder = {
      dataOf: async () => null,
      stateOf(schemaPath: string, data: Record<string, unknown>) {
        const { fieldSchemaMap } = buildFieldSchemaMap({
          collectionSlug: NOTES,
          config: payload.config,
          i18n: req.i18n,
        });
        const found = fieldSchemaMap.get(schemaPath);
        return fieldSchemasToFormState({
          collectionSlug: NOTES,
          data,
          fields: found && "fields" in found ? found.fields : [],
          fieldSchemaMap,
          id: noteId,
          initialBlockData: data,
          mockRSCs: true,
          operation: "update",
          permissions: {},
          preferences: { fields: {} },
          renderAllFields: false,
          req,
          schemaPath,
          skipValidation: true,
        });
      },
    };

    const addAWholeNote = async () => {
      payloadForm.settleByItself(false);
      const { newRowId } = await operateOnRows(
        form,
        field(),
        { beside: "first", blockType: "note", side: "after", type: "add" },
        turnOf(builder)
      );
      return String(newRowId);
    };

    it("holds the defaults of the block in the form from the start", async () => {
      await addAWholeNote();

      expect(textsOfTheRows()).toEqual(["First", DEFAULT_TEXT, "Second"]);
      expect(payloadForm.valueAt("layout.1.theme")).toBe("plain");
    });

    it("is told nothing the server added, neither by the answer to the change nor by the answer to a save", async () => {
      await addAWholeNote();
      const sent = payloadForm.read();

      const toTheChange = await answerOfTheServerFor(sent);
      const toTheSave = await answerOfTheServerFor(toTheChange, sent);

      expect(addedByTheServerIn(toTheChange)).toEqual([]);
      expect(addedByTheServerIn(toTheSave)).toEqual([]);
    });

    it("keeps the next row whole even when the row is removed before those answers are merged", async () => {
      await addAWholeNote();
      const sent = payloadForm.read();
      const toTheChange = await answerOfTheServerFor(sent);
      const toTheSave = await answerOfTheServerFor(toTheChange, sent);

      payloadForm.actions.remove({ path: "layout", rowIndex: 1 });
      payloadForm.mergeFromTheServer(toTheChange);
      payloadForm.mergeFromTheServer(toTheSave);

      expect(payloadForm.rowIdsOf("layout")).toEqual(["first", "second"]);
      expect(textsOfTheRows()).toEqual(["First", "Second"]);
      expect(payloadForm.valueAt("layout.1.theme")).toBe("dark");
    });
  });

  it("loses the next row to the answer of a save as well, sent while the bare row was all the form held", async () => {
    await addANote();
    const sentWithTheSave = payloadForm.read();
    const toTheChange = await answerOfTheServerFor(sentWithTheSave);
    payloadForm.mergeFromTheServer(toTheChange);
    expect(payloadForm.read().layout?.rows?.[1]).toMatchObject({ isLoading: false });

    const toTheSave = await answerOfTheServerFor(payloadForm.read(), sentWithTheSave);
    payloadForm.actions.remove({ path: "layout", rowIndex: 1 });
    payloadForm.mergeFromTheServer(toTheSave);

    expect(textsOfTheRows()).toEqual(["First", DEFAULT_TEXT]);
  });
});
