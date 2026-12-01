import type { FormState, SanitizedDocumentPermissions } from "payload";

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { RowsForm } from "../../src/admin/inlineEditing/rowOperation";
import type { SchemaField } from "../../src/shared/editableSchema/schemaOfFields";
import type { VeRemovedRow, VeRowOperation } from "../../src/shared/protocol";
import type { PayloadForm } from "../support/payloadForm";

import {
  NEW_ROW_TIME_LIMIT_MS,
  operateOnRows,
  rowOptionsOf,
} from "../../src/admin/inlineEditing/rowOperation";
import { rowsFieldConfigAt } from "../../src/admin/inlineEditing/rowsFieldConfig";

import { payloadFormOf } from "../support/payloadForm";

const PAGE = { collectionSlug: "pages", docId: "7", kind: "collection", locale: "en" } as const;

const LAYOUT = { ...PAGE, path: "layout" };

const TEXT = { name: "label", type: "text" };

const QUOTE_BLOCK = { fields: [TEXT], slug: "quote" };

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
                  { name: "title", type: "text" },
                  {
                    fields: [{ fields: [TEXT], name: "items", type: "array" }],
                    type: "row",
                  },
                ],
                slug: "grid",
              },
            ],
            maxRows: 4,
            minRows: 1,
            name: "layout",
            type: "blocks",
          },
        ],
        label: "Content",
      },
      {
        fields: [{ admin: { readOnly: true }, fields: [TEXT], name: "links", type: "array" }],
        name: "seo",
      },
    ],
    type: "tabs",
  },
  {
    fields: [{ fields: [TEXT], name: "tags", type: "array" }],
    name: "meta",
    type: "group",
  },
] as unknown as SchemaField[];

const text = (value: string) => ({ initialValue: value, valid: true, value });

const FORM_STATE: FormState = {
  layout: {
    rows: [
      { blockType: "hero", id: "hero" },
      { blockType: "grid", id: "grid" },
      { blockType: "quote", id: "quote" },
    ],
    value: 3,
  },
  "layout.0.blockType": text("hero"),
  "layout.0.id": text("hero"),
  "layout.0.title": text("Hello"),
  "layout.1.blockType": text("grid"),
  "layout.1.id": text("grid"),
  "layout.1.items": { rows: [{ id: "one" }, { id: "two" }], value: 2 },
  "layout.1.items.0.id": text("one"),
  "layout.1.items.0.label": text("One"),
  "layout.1.items.1.id": text("two"),
  "layout.1.items.1.label": text("Two"),
  "layout.1.title": text("Grid"),
  "layout.2.blockType": text("quote"),
  "layout.2.id": text("quote"),
  "layout.2.label": text("Said"),
  "meta.tags": { rows: [{ id: "tag" }], value: 1 },
  "meta.tags.0.id": text("tag"),
  "meta.tags.0.label": text("News"),
  "seo.links": { rows: [{ id: "link" }], value: 1 },
  "seo.links.0.id": text("link"),
  "seo.links.0.label": text("Home"),
  title: text("Page"),
};

const EVERY_FIELD = { fields: true, update: true } as unknown as SanitizedDocumentPermissions;

const permissionsOf = (fields: object) =>
  ({ fields, update: true }) as unknown as SanitizedDocumentPermissions;

describe("the config of a field of rows in the open form", () => {
  const configAt = (formPath: string) =>
    rowsFieldConfigAt({ fields: FIELDS, slug: "pages" }, formPath, FORM_STATE, {
      quote: QUOTE_BLOCK as never,
    });

  it("is found through a tab without a name", () => {
    expect(configAt("layout")).toEqual({
      kind: "blocks",
      maxRows: 4,
      minRows: 1,
      readOnly: false,
      schemaPath: "pages.layout",
    });
  });

  it("is found through a named tab, with what makes it read-only", () => {
    expect(configAt("seo.links")).toMatchObject({ kind: "array", readOnly: true });
  });

  it("is found through a group", () => {
    expect(configAt("meta.tags")).toEqual({
      kind: "array",
      maxRows: null,
      minRows: 0,
      readOnly: false,
      schemaPath: "pages.meta.tags",
    });
  });

  it("is found in the block of the row the form holds at the index, through a row of fields", () => {
    expect(configAt("layout.1.items")).toEqual({
      kind: "array",
      maxRows: null,
      minRows: 0,
      readOnly: false,
      schemaPath: "pages.layout.grid.items",
    });
  });

  it("is none in a block that declares no such field", () => {
    expect(configAt("layout.0.items")).toBeNull();
  });

  it("is none for a field that holds no rows or does not exist", () => {
    expect(configAt("title")).toBeNull();
    expect(configAt("missing")).toBeNull();
    expect(configAt("layout.1.title")).toBeNull();
  });
});

describe("row operations in the open form", () => {
  let payloadForm: PayloadForm;
  let form: RowsForm;

  const formOf = (overrides: Partial<RowsForm> = {}): RowsForm => ({
    actions: payloadForm.actions,
    document: PAGE,
    entity: { fields: FIELDS, slug: "pages" },
    isDisabled: false,
    permissions: EVERY_FIELD,
    readFormState: payloadForm.read,
    referencedBlocks: { quote: QUOTE_BLOCK as never },
    ...overrides,
  });

  const operate = (operation: VeRowOperation, field: { path: string } = LAYOUT) =>
    operateOnRows(form, { ...PAGE, ...field }, operation);

  beforeEach(async () => {
    payloadForm = await payloadFormOf(FORM_STATE);
    form = formOf();
  });

  describe("the options of a field", () => {
    it("tell its kind, its rows in the order of the form and its limits", () => {
      expect(rowOptionsOf(form, LAYOUT, "grid")).toEqual({
        canUpdate: true,
        kind: "blocks",
        maxRows: 4,
        minRows: 1,
        readOnly: false,
        rowIds: ["hero", "grid", "quote"],
      });
    });

    it("are found by the id of the row when the index the page rendered is stale", () => {
      expect(rowOptionsOf(form, { ...PAGE, path: "layout.0.items" }, "two")).toMatchObject({
        kind: "array",
        rowIds: ["one", "two"],
      });
    });

    it("are found by the path alone for a request that names no row", () => {
      expect(rowOptionsOf(form, { ...PAGE, path: "meta.tags" })).toMatchObject({
        rowIds: ["tag"],
      });
    });

    it("are none for a row no field of that shape holds", () => {
      expect(rowOptionsOf(form, LAYOUT, "gone")).toBeNull();
      expect(rowOptionsOf(form, { ...PAGE, path: "meta.tags" }, "grid")).toBeNull();
    });

    it("are none for a page in another locale than the form", () => {
      expect(rowOptionsOf(form, { ...LAYOUT, locale: "de" }, "grid")).toBeNull();
    });

    it("say the editor may not update a field the permissions keep from them", () => {
      form = formOf({ permissions: permissionsOf({ layout: { read: true } }) });

      expect(rowOptionsOf(form, LAYOUT, "grid")?.canUpdate).toBe(false);
    });

    it("say the editor may update the rows of an inner field the permissions grant", () => {
      form = formOf({
        permissions: permissionsOf({
          layout: {
            blocks: { grid: { fields: { items: { update: true } } } },
            update: true,
          },
        }),
      });

      expect(rowOptionsOf(form, { ...PAGE, path: "layout.1.items" }, "one")?.canUpdate).toBe(true);
    });

    it("say nothing can be updated while the form is disabled", () => {
      form = formOf({ isDisabled: true });

      expect(rowOptionsOf(form, LAYOUT, "grid")?.canUpdate).toBe(false);
    });

    it("say a read-only field is read-only", () => {
      expect(rowOptionsOf(form, { ...PAGE, path: "seo.links" }, "link")?.readOnly).toBe(true);
    });
  });

  describe("a move", () => {
    it("moves the row one place up with everything it holds", async () => {
      expect(await operate({ by: -1, rowId: "grid", type: "move" })).toEqual({ ok: true });

      expect(payloadForm.rowIdsOf("layout")).toEqual(["grid", "hero", "quote"]);
      expect(payloadForm.valueAt("layout.0.title")).toBe("Grid");
      expect(payloadForm.rowIdsOf("layout.0.items")).toEqual(["one", "two"]);
      expect(payloadForm.valueAt("layout.1.title")).toBe("Hello");
    });

    it("moves the row one place down", async () => {
      await operate({ by: 1, rowId: "grid", type: "move" });

      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "quote", "grid"]);
    });

    it("moves a row of an inner field addressed with a stale index", async () => {
      await operate({ by: 1, rowId: "grid", type: "move" });

      const answer = await operate(
        { by: 1, rowId: "one", type: "move" },
        { path: "layout.1.items" }
      );

      expect(answer).toEqual({ ok: true });
      expect(payloadForm.rowIdsOf("layout.2.items")).toEqual(["two", "one"]);
    });

    it("is refused past the first and the last place", async () => {
      expect(await operate({ by: -1, rowId: "hero", type: "move" })).toEqual({
        ok: false,
        refusal: "limit",
      });
      expect(await operate({ by: 1, rowId: "quote", type: "move" })).toEqual({
        ok: false,
        refusal: "limit",
      });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });
  });

  describe("a duplication", () => {
    it("puts a copy after the row and answers the id of the copy", async () => {
      const answer = await operate({ rowId: "grid", type: "duplicate" });

      const copyId = payloadForm.rowIdsOf("layout")[2];
      expect(answer).toEqual({ newRowId: copyId, ok: true });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", copyId, "quote"]);
      expect(copyId).not.toBe("grid");
      expect(payloadForm.valueAt("layout.2.title")).toBe("Grid");
      expect(payloadForm.valueAt("layout.2.items.1.label")).toBe("Two");
    });

    it("waits for the form to hold the copy before it answers", async () => {
      payloadForm.applyLater(60);

      const answer = await operate({ rowId: "hero", type: "duplicate" });

      expect(answer.newRowId).toBe(payloadForm.rowIdsOf("layout")[1]);
    });

    it("answers without the id of the copy when the form never shows one", async () => {
      vi.useFakeTimers();
      payloadForm.applyLater(NEW_ROW_TIME_LIMIT_MS * 2);

      const answered = operate({ rowId: "hero", type: "duplicate" });
      await vi.advanceTimersByTimeAsync(NEW_ROW_TIME_LIMIT_MS);

      expect(await answered).toEqual({ ok: true });
      vi.useRealTimers();
    });

    it("is refused in a field that is full", async () => {
      await operate({ rowId: "grid", type: "duplicate" });

      expect(await operate({ rowId: "grid", type: "duplicate" })).toEqual({
        ok: false,
        refusal: "limit",
      });
      expect(payloadForm.rowIdsOf("layout")).toHaveLength(4);
    });
  });

  describe("a removal", () => {
    it("removes the row and answers what it held and where it was", async () => {
      const answer = await operate({ rowId: "grid", type: "remove" });

      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "quote"]);
      expect(payloadForm.valueAt("layout.1.label")).toBe("Said");
      expect(answer).toMatchObject({
        ok: true,
        removed: { beside: "hero", row: { blockType: "grid" }, side: "after" },
      });
    });

    it("places a removed first row before the row that followed it", async () => {
      const answer = await operate({ rowId: "hero", type: "remove" });

      expect(answer.removed).toMatchObject({ beside: "grid", side: "before" });
    });

    it("places the only row of a field beside no row", async () => {
      const answer = await operate({ rowId: "tag", type: "remove" }, { path: "meta.tags" });

      expect(answer.removed).toMatchObject({ beside: null, side: "before" });
      expect(payloadForm.rowIdsOf("meta.tags")).toEqual([]);
    });

    it("is refused in a field that holds its fewest rows", async () => {
      await operate({ rowId: "grid", type: "remove" });
      await operate({ rowId: "quote", type: "remove" });

      expect(await operate({ rowId: "hero", type: "remove" })).toEqual({
        ok: false,
        refusal: "limit",
      });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero"]);
    });

    it("answers a value that crosses to the window of the page, without what only the admin renders", async () => {
      const withComponents = structuredClone(FORM_STATE);
      Object.assign(withComponents["layout.1.title"] as object, {
        customComponents: { Field: () => null },
        validate: () => true,
      });
      Object.assign(withComponents["layout.1.items"]?.rows?.[0] as object, {
        customComponents: { RowLabel: Symbol("label") },
      });
      form = formOf({ readFormState: () => withComponents });

      const answer = await operate({ rowId: "grid", type: "remove" });

      expect(() => structuredClone(answer)).not.toThrow();
      expect(JSON.stringify(answer)).not.toContain("customComponents");
    });
  });

  describe("the undo of a removal", () => {
    const removedRow = async (rowId: string, field = LAYOUT): Promise<VeRemovedRow> => {
      const { removed } = await operate({ rowId, type: "remove" }, field);
      return structuredClone(removed) as VeRemovedRow;
    };

    it("puts the row back where it was with its id, its block and all it held", async () => {
      const removed = await removedRow("grid");

      const answer = await operate({ ...removed, type: "add" });

      expect(answer).toEqual({ newRowId: "grid", ok: true });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
      expect(payloadForm.read().layout?.rows?.[1]).toMatchObject({ blockType: "grid", id: "grid" });
      expect(payloadForm.valueAt("layout.1.title")).toBe("Grid");
      expect(payloadForm.valueAt("layout.1.blockType")).toBe("grid");
      expect(payloadForm.rowIdsOf("layout.1.items")).toEqual(["one", "two"]);
      expect(payloadForm.valueAt("layout.1.items.1.label")).toBe("Two");
      expect(payloadForm.valueAt("layout.2.label")).toBe("Said");
    });

    it("puts a first row back before the row that followed it", async () => {
      const removed = await removedRow("hero");

      await operate({ ...removed, type: "add" });

      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
      expect(payloadForm.valueAt("layout.0.title")).toBe("Hello");
    });

    it("puts the only row of a field back into the empty field", async () => {
      const tags = { ...PAGE, path: "meta.tags" };
      const removed = await removedRow("tag", tags);

      const answer = await operate({ ...removed, type: "add" }, tags);

      expect(answer).toEqual({ newRowId: "tag", ok: true });
      expect(payloadForm.rowIdsOf("meta.tags")).toEqual(["tag"]);
      expect(payloadForm.valueAt("meta.tags.0.label")).toBe("News");
    });

    it("follows the row it was beside when that row moved since", async () => {
      const removed = await removedRow("grid");
      await operate({ by: 1, rowId: "hero", type: "move" });

      await operate({ ...removed, type: "add" });

      expect(payloadForm.rowIdsOf("layout")).toEqual(["quote", "hero", "grid"]);
    });

    it("is refused as changed elsewhere when the row it was beside is gone", async () => {
      const removed = await removedRow("quote");
      await operate({ rowId: "grid", type: "remove" });

      expect(await operate({ ...removed, type: "add" })).toEqual({ ok: false, refusal: "changed" });
    });

    it("is refused the second time, as the form holds the row again", async () => {
      const removed = await removedRow("grid");
      await operate({ ...removed, type: "add" });

      expect(await operate({ ...removed, type: "add" })).toEqual({ ok: false, refusal: "changed" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });

    it("is refused in a field that filled up since", async () => {
      const removed = await removedRow("grid");
      await operate({ rowId: "hero", type: "duplicate" });
      await operate({ rowId: "hero", type: "duplicate" });

      expect(await operate({ ...removed, type: "add" })).toEqual({ ok: false, refusal: "limit" });
    });

    it.each([
      ["nothing", undefined],
      ["a text", "grid"],
      ["a state that is no form state", { state: { id: "grid" } }],
      ["a state without the id of its row", { state: { title: { value: "Grid" } } }],
    ])("is refused for a value of %s", async (_name, row) => {
      const answer = await operate({ beside: "hero", row, side: "after", type: "add" });

      expect(answer).toEqual({ ok: false, refusal: "not-editable" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });
  });

  describe("is refused", () => {
    it("as changed elsewhere for a row the form no longer holds", async () => {
      expect(await operate({ by: 1, rowId: "gone", type: "move" })).toEqual({
        ok: false,
        refusal: "changed",
      });
    });

    it("for an editor who may not update the field", async () => {
      form = formOf({ permissions: permissionsOf({ layout: { read: true } }) });

      expect(await operate({ rowId: "grid", type: "remove" })).toEqual({
        ok: false,
        refusal: "not-editable",
      });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });

    it("while the form is disabled", async () => {
      form = formOf({ isDisabled: true });

      expect(await operate({ by: 1, rowId: "grid", type: "move" })).toEqual({
        ok: false,
        refusal: "not-editable",
      });
    });

    it("in a read-only field", async () => {
      const answer = await operate({ rowId: "link", type: "duplicate" }, { path: "seo.links" });

      expect(answer).toEqual({ ok: false, refusal: "not-editable" });
      expect(payloadForm.rowIdsOf("seo.links")).toEqual(["link"]);
    });

    it("for a page in another locale than the form", async () => {
      const answer = await operateOnRows(
        form,
        { ...LAYOUT, locale: "de" },
        { by: 1, rowId: "grid", type: "move" }
      );

      expect(answer).toEqual({ ok: false, refusal: "not-editable" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });

    it("for the operations a later version brings", async () => {
      expect(await operate({ hidden: true, rowId: "grid", type: "setVisibility" })).toEqual({
        ok: false,
        refusal: "not-editable",
      });
      expect(
        await operate({ beside: "grid", blockType: "hero", side: "after", type: "add" })
      ).toEqual({ ok: false, refusal: "not-editable" });
    });
  });
});
