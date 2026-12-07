import type { FormState } from "payload";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { RowsForm } from "../../src/admin/inlineEditing/rowOperation";
import type { OpenDocumentForm } from "../../src/admin/inlineEditing/useOpenDocumentForm";
import type { SchemaField } from "../../src/shared/editableSchema/schemaOfFields";
import type { VeRowOperation } from "../../src/shared/protocol";
import type { PayloadForm } from "../support/payloadForm";

import { createUnsavedRowOperations } from "../../src/admin/inlineEditing/unsavedRowOperations";
import { createRemovedRows } from "../../src/admin/inlineEditing/removedRows";
import { turnOfARowOperation } from "../../src/admin/inlineEditing/rowOperation";
import { answerRowsRequest } from "../../src/admin/inlineEditing/rowsRequest";
import { ROW_ADD_ANSWER_TIME_LIMIT_MS } from "../../src/client/inlineEditing/adminEditChannel";
import {
  formTurnsOf,
  hasFormRendered,
  ROW_ADD_ANSWER_TOLD_WITHIN_MS,
  ROW_ADD_TIME_LIMIT_MS,
  ROW_OPERATION_TIME_LIMIT_MS,
  ROWS_SETTLE_CHECK_MS,
  writesInTurnOf,
} from "../../src/admin/inlineEditing/settlingRows";

import { emptyRowBuilder, payloadFormOf } from "../support/payloadForm";

const PAGE = { collectionSlug: "pages", docId: "7", kind: "collection" } as const;

const LAYOUT = { ...PAGE, locale: "en", path: "layout" };

const FIELDS = [
  {
    blocks: [{ fields: [{ name: "title", type: "text" }], slug: "hero" }],
    name: "layout",
    type: "blocks",
  },
] as unknown as SchemaField[];

const text = (value: string) => ({ initialValue: value, valid: true, value });

const ROW_IDS = ["a", "b", "c", "d"];

const FORM_STATE: FormState = {
  layout: { rows: ROW_IDS.map((id) => ({ blockType: "hero", id })), value: ROW_IDS.length },
  ...Object.fromEntries(
    ROW_IDS.flatMap((id, index) => [
      [`layout.${index}.id`, text(id)],
      [`layout.${index}.title`, text(`Title of ${id}`)],
    ])
  ),
};

const RENDER_LAG_MS = 30;

describe("what the page asks of one form of the admin, taken in turn", () => {
  let payloadForm: PayloadForm;
  let isSaving: boolean;
  let isDisabled: boolean;
  let told: { ok: boolean; refusal?: string; requestId: string }[];
  let form: OpenDocumentForm;
  let key: object;

  const rows = (): RowsForm => ({
    actions: payloadForm.actions,
    document: { ...PAGE, locale: "en" },
    entity: { fields: FIELDS, slug: "pages" },
    hasSeveralLocales: false,
    get isDisabled() {
      return isDisabled;
    },
    isSaving: () => isSaving,
    languages: ["en"],
    permissions: { fields: true, update: true } as never,
    readFormState: payloadForm.read,
    referencedBlocks: {},
    removedRows: createRemovedRows(),
    visibilityField: null,
  });

  const ask = (operation: VeRowOperation, requestId: string) =>
    answerRowsRequest(
      { field: LAYOUT, isOfTheForm: true, operation, requestId } as never,
      form,
      emptyRowBuilder,
      createUnsavedRowOperations()
    );

  const titles = () =>
    payloadForm
      .rowIdsOf("layout")
      .map((_id, index) => payloadForm.valueAt(`layout.${index}.title`));

  beforeEach(async () => {
    vi.useFakeTimers();
    payloadForm = await payloadFormOf(FORM_STATE);
    isSaving = false;
    isDisabled = false;
    told = [];
    key = {};
    form = {
      rows,
      tell: (message: never) => told.push(message),
      turns: () => formTurnsOf(key),
      writeInTurn: (write: () => boolean, refuse: () => void) =>
        writesInTurnOf(formTurnsOf(key), payloadForm.read)(write, refuse),
    } as unknown as OpenDocumentForm;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("removes the rows two operations named, though both waited and the form shows each change a moment late", async () => {
    isSaving = true;
    payloadForm.applyLater(RENDER_LAG_MS);
    const first = ask({ rowId: "a", type: "remove" }, "r-1");
    const second = ask({ rowId: "c", type: "remove" }, "r-2");

    await vi.advanceTimersByTimeAsync(500);
    isSaving = false;
    await vi.advanceTimersByTimeAsync(500);
    await Promise.all([first, second]);

    expect(payloadForm.rowIdsOf("layout")).toEqual(["b", "d"]);
    expect(told.map(({ ok, requestId }) => [requestId, ok])).toEqual([
      ["r-1", true],
      ["r-2", true],
    ]);
  });

  it("goes on the moment the form tells of a render, without waiting for a timer the browser slows down in a tab it does not draw", async () => {
    const turns = formTurnsOf(key);
    const before = payloadForm.read();
    let hasGoneOn = false;
    void turns.inTurn(async () => {
      await hasFormRendered(payloadForm.read, before, turns.untilRendered);
      hasGoneOn = true;
    });
    await Promise.resolve();

    payloadForm.actions.remove({ path: "layout", rowIndex: 0 });
    turns.rendered();
    await vi.advanceTimersByTimeAsync(0);

    expect(hasGoneOn).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives the building of a new row longer than any other operation, for the server may start cold", () => {
    const arrivedAt = 1000;
    const ofAnAdd = turnOfARowOperation(emptyRowBuilder, arrivedAt, true);
    const ofAMove = turnOfARowOperation(emptyRowBuilder, arrivedAt);

    expect(ofAnAdd.mutatesBefore.at - arrivedAt).toBe(ROW_ADD_TIME_LIMIT_MS);
    expect(ofAMove.mutatesBefore.at - arrivedAt).toBe(ROW_OPERATION_TIME_LIMIT_MS);
    expect(ROW_ADD_TIME_LIMIT_MS).toBeLessThan(ROW_ADD_ANSWER_TOLD_WITHIN_MS);
    expect(ROW_ADD_ANSWER_TOLD_WITHIN_MS).toBeLessThan(ROW_ADD_ANSWER_TIME_LIMIT_MS);
    expect(ofAnAdd.answersBefore.at - arrivedAt).toBe(ROW_ADD_ANSWER_TOLD_WITHIN_MS);
  });

  it("runs the second operation only once the form shows what the first one did", async () => {
    payloadForm.applyLater(RENDER_LAG_MS);
    void ask({ by: 1, rowId: "a", type: "move" }, "r-1");
    void ask({ rowId: "b", type: "remove" }, "r-2");

    await vi.advanceTimersByTimeAsync(RENDER_LAG_MS - 1);
    expect(told.map(({ requestId }) => requestId)).toEqual(["r-1"]);

    await vi.advanceTimersByTimeAsync(500);

    expect(payloadForm.rowIdsOf("layout")).toEqual(["a", "c", "d"]);
  });

  it("writes a text edit that comes right after an operation into the row it is of, not the one at its old index", async () => {
    payloadForm.applyLater(RENDER_LAG_MS);
    const writeIntoTheRowOf = (rowId: string, value: string) =>
      form.writeInTurn(
        () => {
          const index = payloadForm.rowIdsOf("layout").indexOf(rowId);
          payloadForm.actions.set({ path: `layout.${index}.title`, value });
          return true;
        },
        () => undefined
      );

    void ask({ rowId: "a", type: "remove" }, "r-1");
    writeIntoTheRowOf("c", "Edited");
    await vi.advanceTimersByTimeAsync(500);

    expect(payloadForm.rowIdsOf("layout")).toEqual(["b", "c", "d"]);
    expect(titles()).toEqual(["Title of b", "Edited", "Title of d"]);
  });

  it("keeps the edits of a text, of rich text and of a picked image in the order they came while a row loads", async () => {
    const written: string[] = [];
    payloadForm.settleByItself(false);
    payloadForm.actions.add({ blockType: "hero", path: "layout", rowIndex: 0, schemaPath: "" });
    const write = (name: string) =>
      form.writeInTurn(
        () => {
          written.push(name);
          return false;
        },
        () => written.push(`${name} refused`)
      );

    write("text");
    write("rich text");
    write("image");
    await vi.advanceTimersByTimeAsync(300);
    expect(written).toEqual([]);

    payloadForm.mergeFromTheServer({
      layout: { rows: payloadForm.rowIdsOf("layout").map((id) => ({ id, isLoading: false })) },
    });
    await vi.advanceTimersByTimeAsync(ROWS_SETTLE_CHECK_MS * 4);

    expect(written).toEqual(["text", "rich text", "image"]);
  });

  it("refuses an edit held for a row that never loads, and then the ones behind it", async () => {
    const outcome: string[] = [];
    payloadForm.settleByItself(false);
    payloadForm.actions.add({ blockType: "hero", path: "layout", rowIndex: 0, schemaPath: "" });

    form.writeInTurn(
      () => outcome.push("written") > 0,
      () => outcome.push("refused")
    );
    await vi.advanceTimersByTimeAsync(ROW_OPERATION_TIME_LIMIT_MS + ROWS_SETTLE_CHECK_MS);

    expect(outcome).toEqual(["refused"]);
  });

  it("reads whether the form can be changed after the wait, not when the operation came", async () => {
    isSaving = true;
    isDisabled = true;
    const removed = ask({ rowId: "a", type: "remove" }, "r-1");
    await vi.advanceTimersByTimeAsync(300);
    isSaving = false;
    isDisabled = false;
    await vi.advanceTimersByTimeAsync(300);
    await removed;

    expect(told).toMatchObject([{ ok: true }]);
    expect(payloadForm.rowIdsOf("layout")).toEqual(["b", "c", "d"]);
  });

  it("writes nothing into a form that was disabled while the operation waited", async () => {
    isSaving = true;
    const removed = ask({ rowId: "a", type: "remove" }, "r-1");
    await vi.advanceTimersByTimeAsync(300);
    isSaving = false;
    isDisabled = true;
    await vi.advanceTimersByTimeAsync(300);
    await removed;

    expect(told).toMatchObject([{ ok: false, refusal: "not-editable" }]);
    expect(payloadForm.rowIdsOf("layout")).toEqual(ROW_IDS);
  });

  it("refuses an operation that waited in the queue past its time, and applies it never", async () => {
    isSaving = true;
    const first = ask({ rowId: "a", type: "remove" }, "r-1");
    const second = ask({ rowId: "b", type: "remove" }, "r-2");
    await vi.advanceTimersByTimeAsync(ROW_OPERATION_TIME_LIMIT_MS + ROWS_SETTLE_CHECK_MS);
    isSaving = false;
    await vi.advanceTimersByTimeAsync(1000);
    await Promise.all([first, second]);

    expect(told).toMatchObject([
      { ok: false, refusal: "busy" },
      { ok: false, refusal: "busy" },
    ]);
    expect(payloadForm.rowIdsOf("layout")).toEqual(ROW_IDS);
  });
});
