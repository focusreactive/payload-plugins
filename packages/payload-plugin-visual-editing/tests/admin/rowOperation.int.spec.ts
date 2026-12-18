import type { FormState, SanitizedDocumentPermissions } from "payload";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  type RemovedRows,
  createRemovedRows,
  REMOVED_ROW_KEPT_MS,
} from "../../src/admin/inlineEditing/removedRows";
import {
  type PreparedRowState,
  type RowsForm,
  type RowStateBuilder,
  type RowTemplates,
  operateOnRows,
  prepareANewRow,
  rowOptionsOf,
} from "../../src/admin/inlineEditing/rowOperation";
import type { SchemaField } from "../../src/shared/editableSchema/schemaOfFields";
import type { VeRowOperation } from "../../src/shared/protocol";
import { type PayloadForm, payloadFormOf, turnOf } from "../support/payloadForm";

import { createPreparedRows } from "../../src/admin/inlineEditing/preparedRows";
import { rowsFieldConfigAt } from "../../src/admin/inlineEditing/rowsFieldConfig";
import {
  ROW_ANSWER_TOLD_WITHIN_MS,
  ROW_OPERATION_TIME_LIMIT_MS,
  ROWS_SETTLE_CHECK_MS,
} from "../../src/admin/inlineEditing/settlingRows";
import { ROW_ANSWER_TIME_LIMIT_MS } from "../../src/client/inlineEditing/adminEditChannel";

const PAGE = { collectionSlug: "pages", docId: "7", kind: "collection", locale: "en" } as const;

const LAYOUT = { ...PAGE, path: "layout" };

const TEXT = { name: "label", type: "text" };

const QUOTE_BLOCK = { fields: [TEXT], labels: { singular: "Quote" }, slug: "quote" };

const FIELDS = [
  { name: "title", type: "text" },
  {
    tabs: [
      {
        fields: [
          {
            blockReferences: ["quote"],
            blocks: [
              {
                admin: { group: { de: "Kopf", en: "Heads" } },
                fields: [{ name: "title", type: "text" }],
                imageAltText: "A hero",
                imageURL: "/thumbnails/hero.png",
                labels: { singular: { de: "Bühne", en: "Hero" } },
                slug: "hero",
              },
              {
                admin: {
                  group: "Layout",
                  images: { thumbnail: { alt: "A grid", url: "https://cdn.example.com/grid.png" } },
                },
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
    fields: [
      { fields: [{ ...TEXT, localized: true }], name: "tags", type: "array" },
      { admin: { isSortable: false }, fields: [TEXT], name: "pinned", type: "array" },
    ],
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
  "meta.pinned": { rows: [{ id: "first" }, { id: "last" }], value: 2 },
  "meta.pinned.0.id": text("first"),
  "meta.pinned.1.id": text("last"),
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

type Node = { type: string; fields?: Record<string, unknown>; children?: Node[] };

const story = () => ({
  root: {
    children: [
      { children: [{ text: "Hello", type: "text" }], type: "paragraph" },
      {
        fields: {
          blockType: "callout",
          id: "block-of-the-template",
          note: {
            root: {
              children: [
                {
                  fields: { blockType: "badge", id: "nested-of-the-template" },
                  type: "block",
                },
              ],
              type: "root",
            },
          },
          text: "Mind this",
        },
        type: "block",
      },
      {
        children: [
          {
            fields: { blockType: "badge", id: "inline-of-the-template" },
            type: "inlineBlock",
          },
          { fields: { id: "link-of-the-template", url: "/docs" }, type: "link" },
        ],
        type: "paragraph",
      },
    ],
    type: "root",
  },
});

const answerOfTheServerFor = (rowIds: string[]): FormState => ({
  layout: { rows: rowIds.map((id) => ({ id, isLoading: false })) },
  "layout.1.title": {
    addedByServer: true,
    initialValue: "Default title",
    valid: true,
    value: "Default title",
  },
});

const blockRowsOf = (...rows: [string, string][]) => ({
  rows: rows.map(([id, blockType]) => ({ blockType, id })),
  value: rows.length,
});

const storyWithBlocks = (blockId: string, inlineId: string) => ({
  root: {
    children: [
      { fields: { blockType: "callout", id: blockId, text: "Mind" }, type: "block" },
      {
        children: [{ fields: { blockType: "badge", id: inlineId }, type: "inlineBlock" }],
        type: "paragraph",
      },
    ],
    type: "root",
  },
});

type StoryWithBlocks = ReturnType<typeof storyWithBlocks>;

const blockIdsIn = (richText: StoryWithBlocks) => [
  richText.root.children[0]?.fields?.id,
  richText.root.children[1]?.children?.[0]?.fields.id,
];

describe("the config of a field of rows in the open form", () => {
  const configAt = (formPath: string) =>
    rowsFieldConfigAt({ fields: FIELDS, slug: "pages" }, formPath, FORM_STATE, {
      quote: QUOTE_BLOCK as never,
    });

  it("is found through a tab without a name", () => {
    expect(configAt("layout")?.blocks.map(({ slug }) => slug)).toEqual(["quote", "hero", "grid"]);
    expect(configAt("layout")).toMatchObject({
      isSortable: true,
      kind: "blocks",
      maxRows: 4,
      minRows: 1,
      readOnly: false,
      schemaPath: "pages._index-1-0.layout",
    });
  });

  it("is found through a named tab, with what makes it read-only", () => {
    expect(configAt("seo.links")).toMatchObject({ kind: "array", readOnly: true });
  });

  it("is found through a group", () => {
    expect(configAt("meta.tags")).toEqual({
      blocks: [],
      fieldsOfAnArrayRow: [{ ...TEXT, localized: true }],
      holdsValuesOfOtherLocales: true,
      isSortable: true,
      kind: "array",
      maxRows: null,
      minRows: 0,
      readOnly: false,
      schemaPath: "pages.meta.tags",
    });
  });

  it("is found in the block of the row the form holds at the index, through a row of fields", () => {
    expect(configAt("layout.1.items")).toEqual({
      blocks: [],
      fieldsOfAnArrayRow: [TEXT],
      holdsValuesOfOtherLocales: false,
      isSortable: true,
      kind: "array",
      maxRows: null,
      minRows: 0,
      readOnly: false,
      schemaPath: "pages._index-1-0.layout.grid._index-1.items",
    });
  });

  it("says whether its rows hold values of other languages: a localized field inside rows that are the same in every language", () => {
    expect(configAt("meta.tags")).toMatchObject({ holdsValuesOfOtherLocales: true });
    expect(configAt("layout")).toMatchObject({ holdsValuesOfOtherLocales: false });
  });

  it("says a field the config keeps in its order cannot be sorted", () => {
    expect(configAt("meta.pinned")).toMatchObject({ isSortable: false });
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
  let removedRows: RemovedRows;

  const formOf = (overrides: Partial<RowsForm> = {}): RowsForm => ({
    actions: payloadForm.actions,
    document: PAGE,
    entity: { fields: FIELDS, slug: "pages" },
    hasSeveralLocales: false,
    isDisabled: false,
    isSaving: () => false,
    languages: ["en"],
    permissions: EVERY_FIELD,
    readFormState: payloadForm.read,
    removedRows,
    visibilityField: null,
    referencedBlocks: { quote: QUOTE_BLOCK as never },
    ...overrides,
  });

  const operate = (operation: VeRowOperation, field: { path: string } = LAYOUT) =>
    operateOnRows(form, { ...PAGE, ...field }, operation, turnOf());

  beforeEach(async () => {
    payloadForm = await payloadFormOf(FORM_STATE);
    removedRows = createRemovedRows();
    form = formOf();
  });

  describe("the options of a field", () => {
    it("tell its kind, its rows in the order of the form and its limits", () => {
      expect(rowOptionsOf(form, LAYOUT, "grid")).toEqual({
        addsRows: true,
        blocks: [
          { label: "Quote", slug: "quote" },
          {
            group: "Heads",
            imageAltText: "A hero",
            imageURL: `${window.location.origin}/thumbnails/hero.png`,
            label: "Hero",
            slug: "hero",
          },
          {
            group: "Layout",
            imageAltText: "A grid",
            imageURL: "https://cdn.example.com/grid.png",
            label: "grid",
            slug: "grid",
          },
        ],
        canUpdate: true,
        hidableRowIds: [],
        hiddenRowIds: [],
        isSortable: true,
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

    it("is refused in a field the config keeps in its order, which its options say", async () => {
      const pinned = { path: "meta.pinned" };

      expect(await operate({ by: 1, rowId: "first", type: "move" }, pinned)).toEqual({
        ok: false,
        refusal: "not-editable",
      });
      expect(payloadForm.rowIdsOf("meta.pinned")).toEqual(["first", "last"]);
      expect(rowOptionsOf(form, { ...PAGE, ...pinned }, "first")?.isSortable).toBe(false);
    });

    it("is refused past the first and the last place, as a row at the edge", async () => {
      expect(await operate({ by: -1, rowId: "hero", type: "move" })).toEqual({
        ok: false,
        refusal: "edge",
      });
      expect(await operate({ by: 1, rowId: "quote", type: "move" })).toEqual({
        ok: false,
        refusal: "edge",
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

    it("answers the id of the copy as soon as the form renders it, not at the next check of a timer", async () => {
      vi.useFakeTimers();
      let shown = payloadForm.read();
      const waitingForARender: (() => void)[] = [];
      form = formOf({
        readFormState: () => shown,
        untilRendered: () =>
          new Promise<void>((resolve) => {
            waitingForARender.push(resolve);
          }),
      });

      const answered = operate({ rowId: "hero", type: "duplicate" });
      await vi.advanceTimersByTimeAsync(0);
      shown = payloadForm.read();
      for (const render of waitingForARender.splice(0)) render();

      expect((await answered).newRowId).toBe(payloadForm.rowIdsOf("layout")[1]);
      vi.useRealTimers();
    });

    it("answers without the id of the copy when the form never shows one", async () => {
      vi.useFakeTimers();
      payloadForm.applyLater(ROW_ANSWER_TOLD_WITHIN_MS * 2);

      const answered = operate({ rowId: "hero", type: "duplicate" });
      await vi.advanceTimersByTimeAsync(ROW_ANSWER_TOLD_WITHIN_MS);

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

  describe("the blocks a field offers", () => {
    const withFilter = (blocksFilterOptions: string[] | undefined) => {
      const filtered = structuredClone(FORM_STATE);
      Object.assign(filtered.layout as object, { blocksFilterOptions });
      return filtered;
    };

    it("are named in the language of the admin, then in English, then by their slug", () => {
      form = formOf({ languages: ["de", "en"] });

      expect(rowOptionsOf(form, LAYOUT, "grid")?.blocks.map(({ label }) => label)).toEqual([
        "Quote",
        "Bühne",
        "grid",
      ]);
    });

    it("are only the ones the filter of the field lets through, as in the drawer of Payload", async () => {
      payloadForm = await payloadFormOf(withFilter(["quote"]));
      form = formOf();

      expect(rowOptionsOf(form, LAYOUT, "grid")?.blocks.map(({ slug }) => slug)).toEqual(["quote"]);
    });

    it("are none when the filter lets nothing through, and all when there is no filter", async () => {
      payloadForm = await payloadFormOf(withFilter([]));
      form = formOf();
      expect(rowOptionsOf(form, LAYOUT, "grid")?.blocks).toEqual([]);

      payloadForm = await payloadFormOf(withFilter(undefined));
      form = formOf();
      expect(rowOptionsOf(form, LAYOUT, "grid")?.blocks).toHaveLength(3);
    });

    it("are none for an array, which adds rows all the same", () => {
      expect(rowOptionsOf(form, { ...PAGE, path: "meta.tags" }, "tag")).toMatchObject({
        addsRows: true,
        blocks: [],
        kind: "array",
      });
    });

    it("cannot be added once the filter holds them back", async () => {
      payloadForm = await payloadFormOf(withFilter(["quote"]));
      form = formOf();

      const answer = await operate({
        beside: "grid",
        blockType: "hero",
        side: "after",
        type: "add",
      });

      expect(answer).toEqual({ ok: false, refusal: "not-editable" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });
  });

  describe("an addition", () => {
    const addBlock = (blockType: string | undefined, beside: string | null, side = "after") =>
      operate({
        beside,
        side: side as "after" | "before",
        type: "add",
        ...(blockType !== undefined && { blockType }),
      });

    it("puts a new block of the picked type after the row and answers its id", async () => {
      const answer = await addBlock("hero", "hero");

      const added = payloadForm.read().layout?.rows?.[1];
      expect(answer).toEqual({ newRowId: added?.id, ok: true });
      expect(added).toMatchObject({ blockType: "hero" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", added?.id, "grid", "quote"]);
      expect(payloadForm.valueAt("layout.1.blockType")).toBe("hero");
      expect(payloadForm.valueAt("layout.2.title")).toBe("Grid");
    });

    it("puts it before the row", async () => {
      const { newRowId } = await addBlock("quote", "hero", "before");

      expect(payloadForm.rowIdsOf("layout")).toEqual([newRowId, "hero", "grid", "quote"]);
    });

    it("waits for the form to hold the new row before it answers", async () => {
      payloadForm.applyLater(60);

      const { newRowId } = await addBlock("hero", "quote");

      expect(newRowId).toBe(payloadForm.rowIdsOf("layout")[3]);
    });

    it("adds an empty row to an array, without a block type", async () => {
      const tags = { path: "meta.tags" };

      const answer = await operate({ beside: "tag", side: "after", type: "add" }, tags);

      expect(payloadForm.rowIdsOf("meta.tags")).toEqual(["tag", answer.newRowId]);
      expect(answer.ok).toBe(true);
    });

    it("adds the first row of an empty field, found by its path", async () => {
      const tags = { path: "meta.tags" };
      await operate({ rowId: "tag", type: "remove" }, tags);

      const answer = await operate({ beside: null, side: "before", type: "add" }, tags);

      expect(payloadForm.rowIdsOf("meta.tags")).toEqual([answer.newRowId]);
    });

    it("adds the first row of an empty inner field under the parent rows its key names", async () => {
      const items = { path: "layout.1.items" };
      await operate({ rowId: "two", type: "remove" }, items);
      await operate({ rowId: "one", type: "remove" }, items);
      await operate({ by: 1, rowId: "grid", type: "move" });

      const answer = await operate({ beside: null, side: "before", type: "add" }, {
        ...items,
        key: "layout.grid.items",
      } as never);

      expect(answer.ok).toBe(true);
      expect(payloadForm.rowIdsOf("layout.2.items")).toEqual([answer.newRowId]);
    });

    it("is refused as changed elsewhere when the parent row its key names is gone", async () => {
      const answer = await operate({ beside: null, side: "before", type: "add" }, {
        key: "layout.gone.items",
        path: "layout.1.items",
      } as never);

      expect(answer).toEqual({ ok: false, refusal: "changed" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });

    it("is refused as changed elsewhere beside a row that is gone, or beside no row in a field that holds rows", async () => {
      expect(await addBlock("hero", "gone")).toEqual({ ok: false, refusal: "changed" });
      expect(await addBlock("hero", null)).toEqual({ ok: false, refusal: "changed" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });

    it.each([
      ["a block the field does not declare", "banner"],
      ["no block type", undefined],
    ])("is refused for %s", async (_name, blockType) => {
      expect(await addBlock(blockType, "hero")).toEqual({ ok: false, refusal: "not-editable" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });

    it("is refused for a block type in an array", async () => {
      const answer = await operate(
        { beside: "tag", blockType: "hero", side: "after", type: "add" },
        { path: "meta.tags" }
      );

      expect(answer).toEqual({ ok: false, refusal: "not-editable" });
    });

    it("takes a limit of no rows as no limit, as Payload does", async () => {
      const unlimited = FIELDS.map((field) =>
        "name" in field && field.name === "meta"
          ? { ...field, fields: [{ fields: [TEXT], maxRows: 0, name: "tags", type: "array" }] }
          : field
      ) as SchemaField[];
      form = formOf({ entity: { fields: unlimited, slug: "pages" } });

      const answer = await operate(
        { beside: "tag", side: "after", type: "add" },
        { path: "meta.tags" }
      );

      expect(answer.ok).toBe(true);
      expect(rowOptionsOf(form, { ...PAGE, path: "meta.tags" }, "tag")?.maxRows).toBe(0);
    });

    it("is refused in a field that is full", async () => {
      await addBlock("hero", "hero");

      expect(await addBlock("hero", "hero")).toEqual({ ok: false, refusal: "limit" });
      expect(payloadForm.rowIdsOf("layout")).toHaveLength(4);
    });

    it("is refused for an editor who may not update the field, in a disabled form and in a read-only field", async () => {
      form = formOf({ permissions: permissionsOf({ layout: { read: true } }) });
      expect(await addBlock("hero", "hero")).toEqual({ ok: false, refusal: "not-editable" });

      form = formOf({ isDisabled: true });
      expect(await addBlock("hero", "hero")).toEqual({ ok: false, refusal: "not-editable" });

      form = formOf();
      const readOnly = await operate(
        { beside: "link", side: "after", type: "add" },
        { path: "seo.links" }
      );
      expect(readOnly).toEqual({ ok: false, refusal: "not-editable" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });

    it("is taken back by the removal of the new row", async () => {
      const { newRowId } = await addBlock("hero", "hero");

      await operate({ rowId: newRowId as string, type: "remove" });

      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });
  });

  describe("an addition from a template", () => {
    const GRID_TEMPLATE = {
      blockType: "grid",
      data: { items: [{ label: "First" }, { label: "Second" }], title: "From a template" },
      id: "t-grid",
    };

    const builtByPayload = (): FormState => ({
      blockType: text("grid"),
      id: text("id-from-the-server"),
      items: {
        lastRenderedPath: "items",
        rows: [
          { customComponents: { RowLabel: "rendered" }, id: "kept-in-the-template" },
          { id: "another-kept-id", lastRenderedPath: "items.1" },
        ],
        value: 2,
      },
      "items.0.id": text("kept-in-the-template"),
      "items.0.label": { ...text("First"), customComponents: { Field: "rendered" } },
      "items.1.id": text("another-kept-id"),
      "items.1.label": text("Second"),
      title: { ...text("From a template"), lastRenderedPath: "title" },
    });

    const templatesWith = (overrides: Partial<RowTemplates> = {}): RowTemplates => ({
      dataOf: vi.fn(async () => GRID_TEMPLATE),
      stateOf: vi.fn(async () => builtByPayload()),
      ...overrides,
    });

    const addFromTemplate = (templates: RowTemplates, blockType = "grid") =>
      operateOnRows(
        form,
        LAYOUT,
        { beside: "hero", blockType, side: "after", templateId: "t-grid", type: "add" },
        turnOf(templates)
      );

    it("asks for the data of that one template and has Payload build the state of its block", async () => {
      const templates = templatesWith();

      await addFromTemplate(templates);

      expect(templates.dataOf).toHaveBeenCalledWith(LAYOUT, "t-grid", expect.any(AbortSignal));
      expect(templates.stateOf).toHaveBeenCalledWith(
        "pages._index-1-0.layout.grid",
        GRID_TEMPLATE.data,
        expect.any(AbortSignal)
      );
    });

    it("adds a row of the block of the template with what the template holds, rows inside it included", async () => {
      const answer = await addFromTemplate(templatesWith());

      const added = payloadForm.read().layout?.rows?.[1];
      expect(answer).toEqual({ newRowId: added?.id, ok: true });
      expect(added).toMatchObject({ blockType: "grid" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", added?.id, "grid", "quote"]);
      expect(payloadForm.valueAt("layout.1.title")).toBe("From a template");
      expect(payloadForm.valueAt("layout.1.blockType")).toBe("grid");
      expect(payloadForm.valueAt("layout.1.items.0.label")).toBe("First");
      expect(payloadForm.valueAt("layout.1.items.1.label")).toBe("Second");
      expect(payloadForm.valueAt("layout.2.title")).toBe("Grid");
    });

    const inAFormAsItWas = async () => {
      payloadForm = await payloadFormOf(FORM_STATE);
      form = formOf();
    };

    const idsOfTheAddedRow = () => [
      String(payloadForm.read().layout?.rows?.[1]?.id),
      ...payloadForm.rowIdsOf("layout.1.items"),
    ];

    it("gives the row and every row inside it an id of its own, never one the template or the server gave", async () => {
      await addFromTemplate(templatesWith());
      const first = idsOfTheAddedRow();
      expect(payloadForm.valueAt("layout.1.items.0.id")).toBe(first[1]);
      expect(payloadForm.valueAt("layout.1.id")).toBe(first[0]);

      await inAFormAsItWas();
      await addFromTemplate(templatesWith());

      const ids = [...first, ...idsOfTheAddedRow()];
      expect(ids).toHaveLength(6);
      expect(new Set(ids).size).toBe(6);
      expect(ids).not.toContain("kept-in-the-template");
      expect(ids).not.toContain("id-from-the-server");
      for (const id of ids) expect(id).toMatch(/^[0-9a-f]{24}$/u);
    });

    it("leaves what the server rendered for the template out, so the form renders the new row itself", async () => {
      await addFromTemplate(templatesWith());

      const state = payloadForm.read();
      expect(state["layout.1.title"]).not.toHaveProperty("lastRenderedPath");
      expect(state["layout.1.items.0.label"]).not.toHaveProperty("customComponents");
      expect(state["layout.1.items"]?.rows?.[0]).not.toHaveProperty("customComponents");
      expect(state["layout.1.items"]?.rows?.[1]).not.toHaveProperty("lastRenderedPath");
    });

    describe("with rich text that holds blocks", () => {
      const withAStory = (): RowTemplates =>
        templatesWith({
          stateOf: async () => ({
            ...builtByPayload(),
            story: { initialValue: story(), valid: true, value: story() },
          }),
        });

      const storyOfRow = (rowIndex: number) =>
        payloadForm.read()[`layout.${rowIndex}.story`]?.value as { root: { children: Node[] } };

      const idsOfBlocksIn = (rowIndex: number) => {
        const [, block, paragraph] = storyOfRow(rowIndex).root.children as [Node, Node, Node];
        const note = block.fields?.note as { root: { children: Node[] } };
        return [
          block.fields?.id,
          note.root.children[0]?.fields?.id,
          paragraph.children?.[0]?.fields?.id,
        ] as string[];
      };

      it("gives every block and inline block in it an id of its own, in rich text inside a block too", async () => {
        await addFromTemplate(withAStory());

        const ids = idsOfBlocksIn(1);
        expect(new Set(ids).size).toBe(3);
        for (const id of ids) expect(id).toMatch(/^[0-9a-f]{24}$/u);
      });

      it("shares no id of a block between two rows added from one template", async () => {
        const templates = withAStory();

        await addFromTemplate(templates);
        const first = idsOfBlocksIn(1);
        await inAFormAsItWas();
        await addFromTemplate(templates);

        expect(new Set([...first, ...idsOfBlocksIn(1)]).size).toBe(6);
      });

      it("changes nothing else of the rich text, and holds the same state as the initial value", async () => {
        await addFromTemplate(withAStory());

        const [paragraph, block, withInline] = storyOfRow(1).root.children as [Node, Node, Node];
        expect(paragraph).toEqual(story().root.children[0]);
        expect(block.fields).toMatchObject({ blockType: "callout", text: "Mind this" });
        expect(withInline.children?.[1]).toEqual({
          fields: { id: "link-of-the-template", url: "/docs" },
          type: "link",
        });
        expect(payloadForm.read()["layout.1.story"]?.initialValue).toEqual(storyOfRow(1));
      });
    });

    it("is refused, with nothing added, for a template that is not known or cannot be read", async () => {
      const answer = await addFromTemplate(templatesWith({ dataOf: async () => null }));

      expect(answer).toEqual({ ok: false, refusal: "failed" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });

    it("is refused for a template of another block than the one the page named", async () => {
      const templates = templatesWith({
        dataOf: async () => ({ ...GRID_TEMPLATE, blockType: "hero" }),
      });

      expect(await addFromTemplate(templates)).toEqual({ ok: false, refusal: "not-editable" });
      expect(templates.stateOf).not.toHaveBeenCalled();
    });

    it("is refused before anything is asked for a block the field does not offer, or without a block", async () => {
      const templates = templatesWith();
      const filtered = structuredClone(FORM_STATE);
      Object.assign(filtered.layout as object, { blocksFilterOptions: ["hero"] });
      payloadForm = await payloadFormOf(filtered);
      form = formOf();

      expect(await addFromTemplate(templates)).toEqual({ ok: false, refusal: "not-editable" });
      expect(await addFromTemplate(templates, "banner")).toEqual({
        ok: false,
        refusal: "not-editable",
      });
      expect(templates.dataOf).not.toHaveBeenCalled();
    });

    it("is refused when Payload builds no state from the data, or building throws", async () => {
      const unbuilt = await addFromTemplate(templatesWith({ stateOf: async () => null }));
      const thrown = addFromTemplate(
        templatesWith({ stateOf: () => Promise.reject(new Error("no such schema")) })
      );

      expect(unbuilt).toEqual({ ok: false, refusal: "failed" });
      expect(await thrown).toEqual({ ok: false, refusal: "failed" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });

    it("is given up, with the request for the template stopped, when the template takes longer than the page waits", async () => {
      vi.useFakeTimers();
      let stopped = false;
      const templates = templatesWith({
        dataOf: (_field, _templateId, signal) =>
          new Promise((resolve) => {
            signal?.addEventListener("abort", () => {
              stopped = true;
            });
            setTimeout(() => resolve(GRID_TEMPLATE), 8000);
          }),
      });

      const added = addFromTemplate(templates);
      await vi.advanceTimersByTimeAsync(ROW_OPERATION_TIME_LIMIT_MS);
      const answer = await added;
      await vi.advanceTimersByTimeAsync(8000);
      vi.useRealTimers();

      expect(answer).toEqual({ ok: false, refusal: "busy" });
      expect(stopped).toBe(true);
      expect(templates.stateOf).not.toHaveBeenCalled();
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });

    it("is placed by the form as it is once the template arrived", async () => {
      const templates = templatesWith({
        dataOf: async () => {
          payloadForm.actions.move({ moveFromIndex: 0, moveToIndex: 2, path: "layout" });
          return GRID_TEMPLATE;
        },
      });

      const { newRowId } = await addFromTemplate(templates);

      expect(payloadForm.rowIdsOf("layout")).toEqual(["grid", "quote", "hero", newRowId]);
    });

    it("is refused when the field filled up while the template was read", async () => {
      const full = templatesWith({
        dataOf: async () => {
          payloadForm.actions.duplicate({ path: "layout", rowIndex: 0 });
          return GRID_TEMPLATE;
        },
      });

      expect(await addFromTemplate(full)).toEqual({ ok: false, refusal: "limit" });
    });

    it("is refused when the row beside it left while the template was read", async () => {
      const gone = templatesWith({
        dataOf: async () => {
          payloadForm.actions.remove({ path: "layout", rowIndex: 0 });
          return GRID_TEMPLATE;
        },
      });

      expect(await addFromTemplate(gone)).toEqual({ ok: false, refusal: "changed" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["grid", "quote"]);
    });

    it("is taken back by the removal of the new row", async () => {
      const { newRowId } = await addFromTemplate(templatesWith());

      await operate({ rowId: newRowId as string, type: "remove" });

      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });
  });

  describe("a removal", () => {
    it("removes the row and answers a token, nothing of what the row held", async () => {
      const answer = await operate({ rowId: "grid", type: "remove" });

      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "quote"]);
      expect(payloadForm.valueAt("layout.1.label")).toBe("Said");
      expect(answer).toEqual({ ok: true, restoreToken: expect.any(String) });
      expect(JSON.stringify(answer)).not.toContain("Grid");
    });

    it("answers another token for each removal", async () => {
      const first = await operate({ rowId: "grid", type: "remove" });
      const second = await operate({ rowId: "quote", type: "remove" });

      expect(second.restoreToken).not.toBe(first.restoreToken);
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
  });

  describe("the undo of a removal", () => {
    const CHANGED = { ok: false, refusal: "changed" };

    const removeRow = async (rowId: string, field: { path: string } = LAYOUT): Promise<string> => {
      const { restoreToken } = await operate({ rowId, type: "remove" }, field);
      return restoreToken as string;
    };

    const restore = (token: string, field: { path: string } = LAYOUT) =>
      operate({ token, type: "restore" }, field);

    it("puts the row back where it was with its id, its block and all it held", async () => {
      const token = await removeRow("grid");

      const answer = await restore(token);

      expect(answer).toEqual({ newRowId: "grid", ok: true });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
      expect(payloadForm.read().layout?.rows?.[1]).toMatchObject({ blockType: "grid", id: "grid" });
      expect(payloadForm.valueAt("layout.1.title")).toBe("Grid");
      expect(payloadForm.valueAt("layout.1.blockType")).toBe("grid");
      expect(payloadForm.rowIdsOf("layout.1.items")).toEqual(["one", "two"]);
      expect(payloadForm.valueAt("layout.1.items.1.label")).toBe("Two");
      expect(payloadForm.valueAt("layout.2.label")).toBe("Said");
    });

    it("says that the row is back in one language only when it holds values of other languages, which the form never had", async () => {
      form = formOf({ hasSeveralLocales: true });
      const tags = { path: "meta.tags" };
      payloadForm.actions.add({
        path: "meta.tags",
        rowIndex: 1,
        schemaPath: "pages.meta.tags",
        subFieldState: { id: text("second") },
      });
      const { restoreToken } = await operate({ rowId: "tag", type: "remove" }, tags);

      expect(await restore(restoreToken as string, tags)).toEqual({
        inOneLocaleOnly: true,
        newRowId: "tag",
        ok: true,
      });
    });

    it("says nothing of other languages in a project with one, and for rows without values of their own per language", async () => {
      form = formOf({ hasSeveralLocales: true });

      expect(await restore(await removeRow("grid"))).toEqual({ newRowId: "grid", ok: true });
    });

    it("puts a first row back before the row that followed it", async () => {
      const token = await removeRow("hero");

      await restore(token);

      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
      expect(payloadForm.valueAt("layout.0.title")).toBe("Hello");
    });

    it("puts the only row of a field back into the empty field", async () => {
      const tags = { path: "meta.tags" };
      const token = await removeRow("tag", tags);
      expect(payloadForm.rowIdsOf("meta.tags")).toEqual([]);

      expect(await restore(token, tags)).toEqual({ newRowId: "tag", ok: true });
      expect(payloadForm.rowIdsOf("meta.tags")).toEqual(["tag"]);
      expect(payloadForm.valueAt("meta.tags.0.label")).toBe("News");
    });

    it("follows the row it was beside when that row moved since", async () => {
      const token = await removeRow("grid");
      await operate({ by: 1, rowId: "hero", type: "move" });

      await restore(token);

      expect(payloadForm.rowIdsOf("layout")).toEqual(["quote", "hero", "grid"]);
    });

    it("lands in the field of its own parent row when the parent rows were reordered since", async () => {
      const items = { path: "layout.1.items" };
      await operate({ rowId: "two", type: "remove" }, items);
      const token = await removeRow("one", items);
      await operate({ by: 1, rowId: "grid", type: "move" });

      const answer = await restore(token, items);

      expect(answer).toEqual({ newRowId: "one", ok: true });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "quote", "grid"]);
      expect(payloadForm.rowIdsOf("layout.2.items")).toEqual(["one"]);
      expect(payloadForm.valueAt("layout.2.items.0.label")).toBe("One");
      expect(payloadForm.read()["layout.1.items"]).toBeUndefined();
    });

    it("takes the field from what the admin kept, not from the path the page names", async () => {
      const token = await removeRow("grid");

      await restore(token, { path: "meta.tags" });

      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
      expect(payloadForm.rowIdsOf("meta.tags")).toEqual(["tag"]);
    });

    it("is refused as changed elsewhere when its parent row is gone", async () => {
      const token = await removeRow("one", { path: "layout.1.items" });
      payloadForm.actions.remove({ path: "layout", rowIndex: 1 });

      expect(await restore(token)).toEqual(CHANGED);
    });

    it("is refused as changed elsewhere when the row it was beside is gone", async () => {
      const token = await removeRow("quote");
      payloadForm.actions.remove({ path: "layout", rowIndex: 1 });

      expect(await restore(token)).toEqual(CHANGED);
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero"]);
    });

    it("is refused the second time, as the token was used", async () => {
      const token = await removeRow("grid");
      await restore(token);

      expect(await restore(token)).toEqual(CHANGED);
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });

    it("is refused for a token the admin never gave, and for the token of an earlier removal", async () => {
      const earlier = await removeRow("grid");
      await removeRow("quote");

      expect(await restore("made-up")).toEqual(CHANGED);
      expect(await restore(earlier)).toEqual(CHANGED);
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero"]);
    });

    it("is refused once the admin no longer keeps the row", async () => {
      vi.useFakeTimers();
      const token = await removeRow("grid");

      vi.advanceTimersByTime(REMOVED_ROW_KEPT_MS);

      expect(await restore(token)).toEqual(CHANGED);
      vi.useRealTimers();
    });

    it("is refused in the form of another locale or another document", async () => {
      const token = await removeRow("grid");

      form = formOf({ document: { ...PAGE, locale: "de" } });
      const inGerman = await operateOnRows(
        form,
        { ...LAYOUT, locale: "de" },
        { token, type: "restore" },
        turnOf()
      );
      form = formOf({ document: { ...PAGE, docId: "8" } });
      const inAnotherPage = await operateOnRows(
        form,
        { ...LAYOUT, docId: "8" },
        { token, type: "restore" },
        turnOf()
      );

      expect(inGerman).toEqual(CHANGED);
      expect(inAnotherPage).toEqual(CHANGED);
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "quote"]);
    });

    it("is refused in a field that filled up since, and done once there is room again", async () => {
      const token = await removeRow("grid");
      await operate({ rowId: "hero", type: "duplicate" });
      await operate({ rowId: "hero", type: "duplicate" });

      expect(await restore(token)).toEqual({ ok: false, refusal: "limit" });

      payloadForm.actions.remove({ path: "layout", rowIndex: 1 });

      expect(await restore(token)).toEqual({ newRowId: "grid", ok: true });
    });

    it("is refused for an editor who may no longer update the field", async () => {
      const token = await removeRow("grid");
      form = formOf({ permissions: permissionsOf({ layout: { read: true } }) });

      expect(await restore(token)).toEqual({ ok: false, refusal: "not-editable" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "quote"]);
    });

    it("gives back a state the admin renders again, without what it rendered before", async () => {
      const rendered = structuredClone(FORM_STATE);
      Object.assign(rendered["layout.1.title"] as object, {
        customComponents: { Field: "rendered" },
        lastRenderedPath: "layout.1.title",
      });
      Object.assign(rendered["layout.1.items"]?.rows?.[0] as object, {
        customComponents: { RowLabel: "rendered" },
        lastRenderedPath: "layout.1.items.0",
      });
      payloadForm = await payloadFormOf(rendered);
      form = formOf();
      const token = await removeRow("grid");

      await restore(token);

      const restored = payloadForm.read();
      expect(restored["layout.1.title"]).toMatchObject({ value: "Grid" });
      expect(restored["layout.1.title"]).not.toHaveProperty("lastRenderedPath");
      expect(restored["layout.1.title"]).not.toHaveProperty("customComponents");
      expect(restored["layout.1.items"]?.rows?.[0]).toMatchObject({ id: "one" });
      expect(restored["layout.1.items"]?.rows?.[0]).not.toHaveProperty("customComponents");
      expect(restored["layout.1.items"]?.rows?.[0]).not.toHaveProperty("lastRenderedPath");
    });
  });

  describe("an addition with the state of its row prepared while the editor chose it", () => {
    const GRID_TEMPLATE = { blockType: "grid", data: { title: "From a template" }, id: "t-grid" };

    const builtGrid = (title = "Default grid"): FormState => ({
      blockType: text("grid"),
      id: text("id-from-the-server"),
      title: text(title),
    });

    const preparing = (stateOf: RowStateBuilder["stateOf"] = async () => builtGrid()) => ({
      dataOf: vi.fn(async () => GRID_TEMPLATE),
      prepared: createPreparedRows<PreparedRowState>(),
      stateOf: vi.fn(stateOf),
    });

    const addAGrid = (builder: RowTemplates, templateId?: string) =>
      operateOnRows(
        form,
        LAYOUT,
        {
          beside: "hero",
          blockType: "grid",
          side: "after",
          type: "add",
          ...(templateId !== undefined && { templateId }),
        },
        turnOf(builder)
      );

    it("adds the row from the state it prepared, without building it again", async () => {
      const builder = preparing();

      prepareANewRow(form, LAYOUT, { blockType: "grid" }, builder);
      const { newRowId } = await addAGrid(builder);

      expect(builder.stateOf).toHaveBeenCalledTimes(1);
      expect(builder.stateOf).toHaveBeenCalledWith("pages._index-1-0.layout.grid", {}, undefined);
      expect(newRowId).not.toBe("id-from-the-server");
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", newRowId, "grid", "quote"]);
      expect(payloadForm.valueAt("layout.1.title")).toBe("Default grid");
    });

    it("uses a prepared state once, and builds the state of the next row of that block anew", async () => {
      const builder = preparing();
      prepareANewRow(form, LAYOUT, { blockType: "grid" }, builder);

      const first = await addAGrid(builder);
      payloadForm.actions.remove({ path: "layout", rowIndex: 3 });
      const second = await addAGrid(builder);

      expect(second.ok).toBe(true);
      expect(builder.stateOf).toHaveBeenCalledTimes(2);
      expect(first.newRowId).not.toBe(second.newRowId);
    });

    it("prepares a template with its data and adds it without asking for either again", async () => {
      const builder = preparing(async () => builtGrid("From a template"));

      prepareANewRow(form, LAYOUT, { blockType: "grid", templateId: "t-grid" }, builder);
      await addAGrid(builder, "t-grid");

      expect(builder.dataOf).toHaveBeenCalledTimes(1);
      expect(builder.stateOf).toHaveBeenCalledTimes(1);
      expect(payloadForm.valueAt("layout.1.title")).toBe("From a template");
    });

    it("keeps apart the bare block and a template of that block", async () => {
      const builder = preparing();

      prepareANewRow(form, LAYOUT, { blockType: "grid", templateId: "t-grid" }, builder);
      await addAGrid(builder);

      expect(builder.stateOf).toHaveBeenCalledTimes(2);
      expect(builder.stateOf).toHaveBeenLastCalledWith(
        "pages._index-1-0.layout.grid",
        {},
        expect.any(AbortSignal)
      );
    });

    it("keeps apart the same block prepared for another document", async () => {
      const builder = preparing();
      const anotherPage = { ...PAGE, docId: "8" };

      prepareANewRow(
        formOf({ document: anotherPage }),
        { ...anotherPage, path: "layout" },
        { blockType: "grid" },
        builder
      );
      await addAGrid(builder);

      expect(builder.stateOf).toHaveBeenCalledTimes(2);
    });

    it("builds the state anew when the one it prepared could not be built", async () => {
      const builder = preparing();
      builder.stateOf.mockRejectedValueOnce(new Error("no state"));

      prepareANewRow(form, LAYOUT, { blockType: "grid" }, builder);
      const answer = await addAGrid(builder);

      expect(answer.ok).toBe(true);
      expect(builder.stateOf).toHaveBeenCalledTimes(2);
    });

    it("prepares nothing for a block the field does not take, a form that is disabled or another locale", () => {
      const builder = preparing();

      prepareANewRow(form, LAYOUT, { blockType: "unknown" }, builder);
      prepareANewRow(formOf({ isDisabled: true }), LAYOUT, { blockType: "grid" }, builder);
      prepareANewRow(form, { ...LAYOUT, locale: "de" }, { blockType: "grid" }, builder);

      expect(builder.stateOf).not.toHaveBeenCalled();
    });
  });

  describe("an addition, with the state of the new row built before it is added", () => {
    const builtHero = (): FormState => ({
      id: text("id-from-the-server"),
      title: { ...text("Default title"), addedByServer: true, lastRenderedPath: "title" },
    });

    const builderOf = (stateOf: RowStateBuilder["stateOf"] = async () => builtHero()) => ({
      dataOf: vi.fn(async () => null),
      stateOf: vi.fn(stateOf),
    });

    const addAHero = (builder: RowTemplates) =>
      operateOnRows(
        form,
        LAYOUT,
        { beside: "hero", blockType: "hero", side: "after", type: "add" },
        turnOf(builder)
      );

    it("asks Payload for the state of an empty row of the block, under the schema path of the block", async () => {
      const builder = builderOf();

      await addAHero(builder);

      expect(builder.stateOf).toHaveBeenCalledWith(
        "pages._index-1-0.layout.hero",
        {},
        expect.any(AbortSignal)
      );
    });

    it("asks for the state of an empty row of an array under the schema path of the array", async () => {
      const builder = builderOf(async () => ({ label: text("") }));

      await operateOnRows(
        form,
        { ...PAGE, path: "meta.tags" },
        { beside: "tag", side: "after", type: "add" },
        turnOf(builder)
      );

      expect(builder.stateOf).toHaveBeenCalledWith("pages.meta.tags", {}, expect.any(AbortSignal));
      expect(payloadForm.read()["meta.tags.1.label"]).toMatchObject({ value: "" });
    });

    it("adds the row with its defaults at once, under an id of the form, so no later answer brings them by path", async () => {
      const answer = await addAHero(builderOf());

      const added = payloadForm.read().layout?.rows?.[1];
      expect(answer).toEqual({ newRowId: added?.id, ok: true });
      expect(added?.id).not.toBe("id-from-the-server");
      expect(payloadForm.valueAt("layout.1.title")).toBe("Default title");
      expect(payloadForm.valueAt("layout.1.blockType")).toBe("hero");
      expect(payloadForm.read()["layout.1.title"]).not.toHaveProperty("lastRenderedPath");
      expect(payloadForm.read()["layout.1.title"]).not.toHaveProperty("addedByServer");
      expect(payloadForm.valueAt("layout.2.title")).toBe("Grid");
    });

    it("places the row by where its neighbour is once the state is built, not where it was when it asked", async () => {
      const builder = builderOf(async () => {
        payloadForm.actions.move({ moveFromIndex: 0, moveToIndex: 2, path: "layout" });
        return builtHero();
      });

      const { newRowId } = await addAHero(builder);

      expect(payloadForm.rowIdsOf("layout")).toEqual(["grid", "quote", "hero", newRowId]);
    });

    it("adds nothing when the neighbour is gone by the time the state is built", async () => {
      const builder = builderOf(async () => {
        payloadForm.actions.remove({ path: "layout", rowIndex: 0 });
        return builtHero();
      });

      expect(await addAHero(builder)).toEqual({ ok: false, refusal: "changed" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["grid", "quote"]);
    });

    it.each([
      ["builds no state, as for a schema path it does not know", async () => null],
      ["fails to build it", () => Promise.reject(new Error("no state"))],
    ])("adds no row, and says it failed, when Payload %s", async (_name, stateOf) => {
      const answer = await addAHero(builderOf(stateOf));

      expect(answer).toEqual({ ok: false, refusal: "failed" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });

    it("adds no bare row at the place it had when it asked, after rows before it were removed meanwhile", async () => {
      const builder = builderOf(() => {
        payloadForm.actions.remove({ path: "layout", rowIndex: 0 });
        return Promise.reject(new Error("no state"));
      });

      const answer = await operateOnRows(
        form,
        LAYOUT,
        { beside: "quote", blockType: "hero", side: "after", type: "add" },
        turnOf(builder)
      );

      expect(answer).toEqual({ ok: false, refusal: "failed" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["grid", "quote"]);
    });

    describe("when Payload takes longer to build the state than the page waits", () => {
      beforeEach(() => {
        vi.useFakeTimers();
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it("gives up before the page does, tells the build to stop, and adds nothing when the state comes after all", async () => {
        let stopped = false;
        const builder = builderOf(
          (_schemaPath, _data, signal) =>
            new Promise((resolve) => {
              signal?.addEventListener("abort", () => {
                stopped = true;
              });
              setTimeout(() => resolve(builtHero()), 8000);
            })
        );

        const added = addAHero(builder);
        await vi.advanceTimersByTimeAsync(ROW_OPERATION_TIME_LIMIT_MS);

        expect(await added).toEqual({ ok: false, refusal: "busy" });
        expect(stopped).toBe(true);

        await vi.advanceTimersByTimeAsync(8000);
        expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
        expect(ROW_OPERATION_TIME_LIMIT_MS).toBeLessThan(ROW_ANSWER_TOLD_WITHIN_MS);
        expect(ROW_ANSWER_TOLD_WITHIN_MS).toBeLessThan(ROW_ANSWER_TIME_LIMIT_MS);
      });

      it("counts the wait for the form and the build against one limit, never one after the other", async () => {
        let isSaving = true;
        form = formOf({ isSaving: () => isSaving });
        const builder = builderOf(
          () =>
            new Promise((resolve) => {
              setTimeout(() => resolve(builtHero()), 2000);
            })
        );

        const added = addAHero(builder);
        await vi.advanceTimersByTimeAsync(2000);
        isSaving = false;
        await vi.advanceTimersByTimeAsync(ROW_OPERATION_TIME_LIMIT_MS);

        expect(await added).toEqual({ ok: false, refusal: "busy" });
        expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
      });

      it("answers an addition whose new row the form never shows before the page stops waiting", async () => {
        payloadForm.applyLater(60_000);

        const added = addAHero(builderOf());
        await vi.advanceTimersByTimeAsync(ROW_ANSWER_TOLD_WITHIN_MS);

        expect(await added).toEqual({ ok: true });
      });
    });

    it("asks for no state of a block the field does not take", async () => {
      const builder = builderOf();

      const answer = await operateOnRows(
        form,
        LAYOUT,
        { beside: "hero", blockType: "banner", side: "after", type: "add" },
        turnOf(builder)
      );

      expect(answer).toEqual({ ok: false, refusal: "not-editable" });
      expect(builder.stateOf).not.toHaveBeenCalled();
    });
  });

  describe("hiding and showing a row", () => {
    const HIDDEN = { name: "_hidden", type: "checkbox" };

    const SECTIONS = [
      {
        blocks: [
          { fields: [{ name: "title", type: "text" }, HIDDEN], slug: "hero" },
          {
            fields: [{ fields: [{ name: "title", type: "text" }, HIDDEN], type: "row" }],
            slug: "banner",
          },
          { fields: [{ name: "title", type: "text" }], slug: "plain" },
          {
            fields: [{ ...HIDDEN, admin: { readOnly: true } }],
            slug: "locked",
          },
          { fields: [{ name: "_hidden", type: "text" }], slug: "named-alike" },
        ],
        name: "sections",
        type: "blocks",
      },
      { fields: [TEXT, HIDDEN], name: "links", type: "array" },
    ] as unknown as SchemaField[];

    const STATE: FormState = {
      links: { rows: [{ id: "one" }, { id: "two" }], value: 2 },
      "links.0._hidden": { initialValue: false, valid: true, value: false },
      "links.0.id": text("one"),
      "links.1._hidden": { initialValue: true, valid: true, value: true },
      "links.1.id": text("two"),
      sections: blockRowsOf(
        ["hero", "hero"],
        ["banner", "banner"],
        ["plain", "plain"],
        ["locked", "locked"],
        ["alike", "named-alike"]
      ),
      "sections.0._hidden": { initialValue: false, valid: true, value: false },
      "sections.0.title": text("Hero"),
      "sections.1._hidden": { initialValue: true, valid: true, value: true },
      "sections.2.title": text("Plain"),
      "sections.3._hidden": { initialValue: true, valid: true, value: true },
      "sections.4._hidden": text("a text"),
    };

    const SECTIONS_FIELD = { ...PAGE, path: "sections" };

    const withVisibility = (overrides: Partial<RowsForm> = {}) =>
      formOf({
        entity: { fields: SECTIONS, slug: "pages" },
        visibilityField: "_hidden",
        ...overrides,
      });

    const setVisibility = (rowId: string, hidden: boolean, field = SECTIONS_FIELD) =>
      operateOnRows(form, field, { hidden, rowId, type: "setVisibility" }, turnOf());

    beforeEach(async () => {
      payloadForm = await payloadFormOf(STATE);
      form = withVisibility();
    });

    it("tells which rows have the field the project named, a checkbox the editor may change, and which of them are hidden", () => {
      expect(rowOptionsOf(form, SECTIONS_FIELD)).toMatchObject({
        hidableRowIds: ["hero", "banner"],
        hiddenRowIds: ["banner"],
      });
      expect(rowOptionsOf(form, { ...PAGE, path: "links" })).toMatchObject({
        hidableRowIds: ["one", "two"],
        hiddenRowIds: ["two"],
      });
    });

    it("tells of no row for a project that named no field", () => {
      form = withVisibility({ visibilityField: null });

      expect(rowOptionsOf(form, SECTIONS_FIELD)).toMatchObject({
        hidableRowIds: [],
        hiddenRowIds: [],
      });
    });

    it("tells of no row the editor may not change the field of", () => {
      const mayNotHideHeroes = permissionsOf({
        sections: {
          blocks: {
            banner: { fields: true },
            hero: { fields: { _hidden: { read: true }, title: { read: true, update: true } } },
          },
          read: true,
          update: true,
        },
      });
      form = withVisibility({ permissions: mayNotHideHeroes });

      expect(rowOptionsOf(form, SECTIONS_FIELD)?.hidableRowIds).toEqual(["banner"]);

      form = withVisibility({ isDisabled: true });
      expect(rowOptionsOf(form, SECTIONS_FIELD)?.hidableRowIds).toEqual([]);
    });

    it("hides a row by setting that field in the form of Payload, and shows it again", async () => {
      expect(await setVisibility("hero", true)).toEqual({ ok: true });
      expect(payloadForm.valueAt("sections.0._hidden")).toBe(true);
      expect(rowOptionsOf(form, SECTIONS_FIELD)?.hiddenRowIds).toEqual(["hero", "banner"]);

      expect(await setVisibility("hero", false)).toEqual({ ok: true });
      expect(payloadForm.valueAt("sections.0._hidden")).toBe(false);
    });

    it("sets the field of the row wherever the row is by then, and of a row of an array", async () => {
      payloadForm.actions.move({ moveFromIndex: 0, moveToIndex: 2, path: "sections" });

      await setVisibility("hero", true);
      await setVisibility("two", false, { ...PAGE, path: "links" });

      expect(payloadForm.valueAt("sections.2._hidden")).toBe(true);
      expect(payloadForm.valueAt("links.1._hidden")).toBe(false);
    });

    it("sets the field of a block that holds it inside a row of fields", async () => {
      await setVisibility("banner", false);

      expect(payloadForm.valueAt("sections.1._hidden")).toBe(false);
    });

    it.each([
      ["a row whose block has no such field", "plain"],
      ["a row whose field is read-only in the admin", "locked"],
      ["a row whose field of that name is no checkbox", "alike"],
    ])("refuses, and changes nothing, for %s", async (_name, rowId) => {
      const before = payloadForm.read();

      expect(await setVisibility(rowId, true)).toEqual({ ok: false, refusal: "not-editable" });
      expect(payloadForm.read()).toEqual(before);
    });

    it("offers nothing for a row whose field a condition of the admin hides, and refuses to set it", async () => {
      const conditioned = structuredClone(STATE);
      Object.assign(conditioned["sections.0._hidden"] as object, { passesCondition: false });
      payloadForm = await payloadFormOf(conditioned);
      form = withVisibility();

      expect(rowOptionsOf(form, SECTIONS_FIELD)?.hidableRowIds).toEqual(["banner"]);
      expect(await setVisibility("hero", true)).toEqual({ ok: false, refusal: "not-editable" });
      expect(payloadForm.valueAt("sections.0._hidden")).toBe(false);
    });

    it("refuses for a row that is gone, and for a project that named no field", async () => {
      expect(await setVisibility("gone", true)).toEqual({ ok: false, refusal: "changed" });

      form = withVisibility({ visibilityField: null });
      expect(await setVisibility("hero", true)).toEqual({ ok: false, refusal: "not-editable" });
    });
  });

  describe("a copy of a row whose rich text holds blocks", () => {
    beforeEach(async () => {
      const held = storyWithBlocks("block-1", "inline-1");
      payloadForm = await payloadFormOf({
        ...FORM_STATE,
        "layout.0.story": { initialValue: held, valid: true, value: held },
      });
      form = formOf();
    });

    it("gets ids of its own for those blocks, which Payload's copy of a row shares with the original", async () => {
      await operate({ rowId: "hero", type: "duplicate" });

      const original = payloadForm.valueAt("layout.0.story") as StoryWithBlocks;
      const copy = payloadForm.valueAt("layout.1.story") as StoryWithBlocks;
      expect(blockIdsIn(original)).toEqual(["block-1", "inline-1"]);
      expect(blockIdsIn(copy)).not.toContain("block-1");
      expect(blockIdsIn(copy)).not.toContain("inline-1");
      expect(new Set(blockIdsIn(copy)).size).toBe(2);
      expect(copy.root.children[0]?.fields).toMatchObject({ blockType: "callout", text: "Mind" });
    });
  });

  describe("while the form saves", () => {
    let isSaving: boolean;

    beforeEach(() => {
      vi.useFakeTimers();
      isSaving = true;
      form = formOf({ isSaving: () => isSaving });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("holds an operation back until the save is answered, whose answer is merged by path as well", async () => {
      const removed = operate({ rowId: "hero", type: "remove" });
      await vi.advanceTimersByTimeAsync(1000);
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);

      isSaving = false;
      await vi.advanceTimersByTimeAsync(ROWS_SETTLE_CHECK_MS);

      expect(await removed).toMatchObject({ ok: true });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["grid", "quote"]);
    });

    it("refuses as still loading when the save does not end in time", async () => {
      const removed = operate({ rowId: "hero", type: "remove" });
      await vi.advanceTimersByTimeAsync(ROW_OPERATION_TIME_LIMIT_MS + ROWS_SETTLE_CHECK_MS);

      expect(await removed).toEqual({ ok: false, refusal: "busy" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });
  });

  describe("while a row the form just added is still loading", () => {
    const ADD_A_HERO: VeRowOperation = {
      beside: "hero",
      blockType: "hero",
      side: "after",
      type: "add",
    };

    const addAHeroThatLoads = async () => {
      payloadForm.settleByItself(false);
      const { newRowId } = await operate(ADD_A_HERO);
      return String(newRowId);
    };

    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("shows what Payload's own form does: the defaults of the new row land in the row that took its place", async () => {
      const added = await addAHeroThatLoads();
      const asked = payloadForm.rowIdsOf("layout");

      payloadForm.actions.remove({ path: "layout", rowIndex: 1 });
      payloadForm.mergeFromTheServer(answerOfTheServerFor(asked));

      expect(asked).toEqual(["hero", added, "grid", "quote"]);
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
      expect(payloadForm.valueAt("layout.1.title")).toBe("Default title");
    });

    it("removes the new row only after the form has its defaults, so they never land in another row", async () => {
      const added = await addAHeroThatLoads();
      const asked = payloadForm.rowIdsOf("layout");

      const undone = operate({ rowId: added, type: "remove" });
      await vi.advanceTimersByTimeAsync(300);
      expect(payloadForm.rowIdsOf("layout")).toEqual(asked);

      payloadForm.mergeFromTheServer(answerOfTheServerFor(asked));
      await vi.advanceTimersByTimeAsync(ROWS_SETTLE_CHECK_MS);

      expect(await undone).toMatchObject({ ok: true });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
      expect(payloadForm.valueAt("layout.1.title")).toBe("Grid");
      expect(payloadForm.valueAt("layout.1.items.0.label")).toBe("One");
    });

    it.each<[string, VeRowOperation]>([
      ["a move", { by: 1, rowId: "hero", type: "move" }],
      ["a removal of another row", { rowId: "quote", type: "remove" }],
    ])("holds %s back until then as well", async (_name, operation) => {
      const added = await addAHeroThatLoads();
      const asked = payloadForm.rowIdsOf("layout");

      const answered = operate(operation);
      await vi.advanceTimersByTimeAsync(1000);
      expect(payloadForm.rowIdsOf("layout")).toEqual(asked);

      payloadForm.mergeFromTheServer(answerOfTheServerFor(asked));
      await vi.advanceTimersByTimeAsync(ROWS_SETTLE_CHECK_MS);

      expect(await answered).toMatchObject({ ok: true });
      const rowIds = payloadForm.rowIdsOf("layout");
      expect(rowIds).not.toEqual(asked);
      expect(payloadForm.valueAt(`layout.${rowIds.indexOf(added)}.title`)).toBe("Default title");
      expect(payloadForm.valueAt(`layout.${rowIds.indexOf("grid")}.title`)).toBe("Grid");
    });

    it("holds the undo of a removal back while the row it put back before is loading", async () => {
      const { restoreToken } = await operate({ rowId: "grid", type: "remove" });
      payloadForm.settleByItself(false);
      await operate({ token: String(restoreToken), type: "restore" });
      const restored = payloadForm.rowIdsOf("layout");

      const moved = operate({ by: -1, rowId: "quote", type: "move" });
      await vi.advanceTimersByTimeAsync(500);
      expect(payloadForm.rowIdsOf("layout")).toEqual(restored);

      payloadForm.mergeFromTheServer({
        layout: { rows: restored.map((id) => ({ id, isLoading: false })) },
      });
      await vi.advanceTimersByTimeAsync(ROWS_SETTLE_CHECK_MS);

      expect(await moved).toEqual({ ok: true });
    });

    it("waits for a row the editor added in the admin too", async () => {
      payloadForm.settleByItself(false);
      payloadForm.actions.add({ blockType: "hero", path: "layout", rowIndex: 1, schemaPath: "" });
      const asked = payloadForm.rowIdsOf("layout");

      const removed = operate({ rowId: "grid", type: "remove" });
      await vi.advanceTimersByTimeAsync(200);
      expect(payloadForm.rowIdsOf("layout")).toEqual(asked);

      payloadForm.mergeFromTheServer(answerOfTheServerFor(asked));
      await vi.advanceTimersByTimeAsync(ROWS_SETTLE_CHECK_MS);

      expect(await removed).toMatchObject({ ok: true });
      expect(payloadForm.valueAt("layout.1.title")).toBe("Default title");
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", asked[1], "quote"]);
    });

    it("refuses as still loading, and changes nothing, when the form never gets its answer", async () => {
      const added = await addAHeroThatLoads();
      const asked = payloadForm.rowIdsOf("layout");

      const undone = operate({ rowId: added, type: "remove" });
      await vi.advanceTimersByTimeAsync(ROW_OPERATION_TIME_LIMIT_MS + ROWS_SETTLE_CHECK_MS);

      expect(await undone).toEqual({ ok: false, refusal: "busy" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(asked);
    });

    it("gives up before the page stops waiting for the answer", () => {
      expect(ROW_OPERATION_TIME_LIMIT_MS).toBeLessThan(ROW_ANSWER_TIME_LIMIT_MS);
    });

    it("still tells the options of the rows at once", async () => {
      await addAHeroThatLoads();

      expect(rowOptionsOf(form, LAYOUT, "grid")?.rowIds).toHaveLength(4);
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
        { by: 1, rowId: "grid", type: "move" },
        turnOf()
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
        await operate({
          beside: "grid",
          blockType: "hero",
          side: "after",
          templateId: "t-1",
          type: "add",
        })
      ).toEqual({ ok: false, refusal: "failed" });
      expect(payloadForm.rowIdsOf("layout")).toEqual(["hero", "grid", "quote"]);
    });
  });
});
