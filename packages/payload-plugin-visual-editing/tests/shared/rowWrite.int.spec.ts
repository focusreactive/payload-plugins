import { describe, expect, it } from "vitest";

import type { RowsOfAField, RowWrite, StoredRow, WrittenRows } from "../../src/shared/rowWrite";

import { newRowId } from "../../src/shared/rowId";
import { applyRowOperation, rowWriteOf } from "../../src/shared/rowWrite";

const BLOCKS: RowsOfAField = {
  blockSlugs: ["hero", "grid", "plain"],
  hidableBlockSlugs: ["hero", "grid"],
  isHidableArray: false,
  isSortable: true,
  kind: "blocks",
  maxRows: null,
  minRows: 0,
  visibilityField: "_hidden",
};

const ARRAY: RowsOfAField = {
  ...BLOCKS,
  blockSlugs: [],
  hidableBlockSlugs: [],
  isHidableArray: true,
  kind: "array",
};

const story = (blockId: string) => ({
  root: {
    children: [
      { children: [{ text: "Hello", type: "text" }], type: "paragraph" },
      { fields: { blockType: "callout", id: blockId, text: "Mind" }, type: "block" },
      {
        children: [
          { fields: { blockType: "badge", id: `${blockId}-inline` }, type: "inlineBlock" },
        ],
        type: "paragraph",
      },
    ],
    type: "root",
  },
});

const ROWS: StoredRow[] = [
  { blockType: "hero", id: "a", title: "A" },
  {
    author: 7,
    blockType: "grid",
    either: { relationTo: "pages", value: 3 },
    id: "b",
    items: [
      { id: "b-1", label: "One", tags: [{ id: "b-1-1", name: "new" }] },
      { id: "b-2", label: "Two" },
    ],
    story: story("node"),
    title: "B",
  },
  { blockType: "plain", id: "c", title: "C" },
];

const idsFrom = () => {
  let made = 0;
  return () => {
    made += 1;
    return `new-${made}`;
  };
};

const TAGS = { fields: [{ name: "name", type: "text" }], name: "tags", type: "array" };

const FIELDS_OF_BLOCKS: Record<string, unknown[]> = {
  grid: [
    { name: "title", type: "text" },
    { name: "settings", type: "json" },
    { fields: [{ name: "label", type: "text" }, TAGS], name: "items", type: "array" },
    { name: "story", type: "richText" },
  ],
  hero: [{ name: "title", type: "text" }],
  plain: [{ name: "title", type: "text" }],
};

const apply = (write: RowWrite, field = BLOCKS, rows = ROWS) =>
  applyRowOperation(rows, field, write, {
    fieldsOf: (row) => FIELDS_OF_BLOCKS[String(row.blockType)] ?? [],
    newId: idsFrom(),
    referencedBlocks: {},
  });

const written = (write: RowWrite, field = BLOCKS, rows = ROWS) =>
  apply(write, field, rows) as WrittenRows;

const idsOf = (rows: readonly StoredRow[]) => rows.map(({ id }) => id);

describe("a row operation on the rows a document stores", () => {
  it("changes no row it was given", () => {
    const before = structuredClone(ROWS);

    written({ rowId: "b", type: "duplicate" });
    written({ hidden: true, rowId: "a", type: "setVisibility" });
    written({ by: 1, rowId: "a", type: "move" });

    expect(ROWS).toEqual(before);
  });

  describe("a move", () => {
    it("puts the row one place further up or down", () => {
      expect(idsOf(written({ by: 1, rowId: "a", type: "move" }).rows)).toEqual(["b", "a", "c"]);
      expect(idsOf(written({ by: -1, rowId: "c", type: "move" }).rows)).toEqual(["a", "c", "b"]);
    });

    it("is refused at the edge, for a row that is gone and in a field that cannot be sorted", () => {
      expect(apply({ by: -1, rowId: "a", type: "move" })).toEqual({ refusal: "edge" });
      expect(apply({ by: 1, rowId: "c", type: "move" })).toEqual({ refusal: "edge" });
      expect(apply({ by: 1, rowId: "gone", type: "move" })).toEqual({ refusal: "changed" });
      expect(apply({ by: 1, rowId: "a", type: "move" }, { ...BLOCKS, isSortable: false })).toEqual({
        refusal: "not-editable",
      });
    });
  });

  describe("an addition", () => {
    it("puts a row of the block before or after the row named, with an id and nothing else", () => {
      const after = written({ beside: "a", blockType: "plain", side: "after", type: "add" });
      const before = written({ beside: "a", blockType: "plain", side: "before", type: "add" });

      expect(after.rows[1]).toEqual({ blockType: "plain", id: "new-1" });
      expect(after.newRowId).toBe("new-1");
      expect(idsOf(after.rows)).toEqual(["a", "new-1", "b", "c"]);
      expect(idsOf(before.rows)).toEqual(["new-1", "a", "b", "c"]);
    });

    it("puts the first row into an empty field, and a row without a block into an array", () => {
      const first = written(
        { beside: null, blockType: "hero", side: "after", type: "add" },
        BLOCKS,
        []
      );
      const ofAnArray = written({ beside: "x", side: "after", type: "add" }, ARRAY, [{ id: "x" }]);

      expect(first.rows).toEqual([{ blockType: "hero", id: "new-1" }]);
      expect(ofAnArray.rows).toEqual([{ id: "x" }, { id: "new-1" }]);
    });

    it("holds what a template gives, under ids of its own at every depth, never the id or the block of the data", () => {
      const data = {
        blockType: "plain",
        id: "of-the-template",
        items: [{ id: "t-1", label: "One" }],
        story: story("t-node"),
        title: "From a template",
      };

      const { rows } = written({
        beside: "c",
        blockType: "grid",
        data,
        side: "after",
        type: "add",
      });
      const added = rows[3] as StoredRow & { items: StoredRow[]; story: ReturnType<typeof story> };

      expect(added).toMatchObject({ blockType: "grid", title: "From a template" });
      expect(added.items[0]).toMatchObject({ label: "One" });
      const ids = [added.id, added.items[0]?.id, added.story.root.children[1]?.fields?.id];
      expect(new Set(ids).size).toBe(3);
      for (const id of ids) expect(String(id)).toMatch(/^new-/u);
    });

    it("is refused for a block the field does not take, a block in an array or none in a blocks field", () => {
      const add = (blockType: string | undefined, field = BLOCKS) =>
        apply({ beside: "a", side: "after", type: "add", ...(blockType && { blockType }) }, field);

      expect(add("banner")).toEqual({ refusal: "not-editable" });
      expect(add(undefined)).toEqual({ refusal: "not-editable" });
      expect(add("hero", ARRAY)).toEqual({ refusal: "not-editable" });
    });

    it("is refused beside a row that is gone, beside no row in a field with rows, and in a full field", () => {
      const add = (beside: string | null, field = BLOCKS) =>
        apply({ beside, blockType: "hero", side: "after", type: "add" }, field);

      expect(add("gone")).toEqual({ refusal: "changed" });
      expect(add(null)).toEqual({ refusal: "changed" });
      expect(add("a", { ...BLOCKS, maxRows: 3 })).toEqual({ refusal: "limit" });
      expect(add("a", { ...BLOCKS, maxRows: 0 })).toMatchObject({ newRowId: "new-1" });
    });
  });

  describe("a copy", () => {
    it("comes right after the row, the same but for its ids", () => {
      const { newRowId: idOfTheCopy, rows } = written({ rowId: "b", type: "duplicate" });
      const copy = rows[2] as (typeof ROWS)[1] & { items: StoredRow[] };

      expect(idsOf(rows)).toEqual(["a", "b", idOfTheCopy, "c"]);
      expect(copy).toMatchObject({
        author: 7,
        blockType: "grid",
        either: { relationTo: "pages", value: 3 },
        title: "B",
      });
      expect(copy.items.map(({ label }) => label)).toEqual(["One", "Two"]);
    });

    it("has ids of its own for itself, every row inside it and every block in its rich text", () => {
      const { rows } = written({ rowId: "b", type: "duplicate" });
      const copy = rows[2] as StoredRow & {
        items: (StoredRow & { tags?: StoredRow[] })[];
        story: ReturnType<typeof story>;
      };
      const [, block, paragraph] = copy.story.root.children;

      const ids = [
        copy.id,
        copy.items[0]?.id,
        copy.items[0]?.tags?.[0]?.id,
        copy.items[1]?.id,
        block?.fields?.id,
        (paragraph?.children?.[0] as { fields?: { id?: string } } | undefined)?.fields?.id,
      ];
      expect(new Set(ids).size).toBe(6);
      for (const id of ids) expect(String(id)).toMatch(/^new-/u);
      expect(copy.story.root.children[0]).toEqual(story("node").root.children[0]);
    });

    it("leaves the ids inside a json value and a relationship as they are, for they are no rows", () => {
      const settings = { id: "kept", steps: [{ id: "step-1" }, { id: "step-2" }] };
      const withSettings = ROWS.map((row) => (row.id === "b" ? { ...row, settings } : row));

      const { rows } = written({ rowId: "b", type: "duplicate" }, BLOCKS, withSettings);

      expect(rows[2]).toMatchObject({
        author: 7,
        either: { relationTo: "pages", value: 3 },
        settings,
      });
    });

    it("is refused for a row of a block the field no longer takes", () => {
      const withoutGrid = { ...BLOCKS, blockSlugs: ["hero", "plain"] };

      expect(apply({ rowId: "b", type: "duplicate" }, withoutGrid)).toEqual({
        refusal: "not-editable",
      });
    });

    it("is refused in a full field and for a row that is gone", () => {
      expect(apply({ rowId: "b", type: "duplicate" }, { ...BLOCKS, maxRows: 3 })).toEqual({
        refusal: "limit",
      });
      expect(apply({ rowId: "gone", type: "duplicate" })).toEqual({ refusal: "changed" });
    });
  });

  describe("a removal", () => {
    it("takes the row out and tells what it was and which row it came after", () => {
      const { removed, rows } = written({ rowId: "b", type: "remove" });

      expect(idsOf(rows)).toEqual(["a", "c"]);
      expect(removed).toEqual({ after: "a", row: ROWS[1] });
      expect(written({ rowId: "a", type: "remove" }).removed?.after).toBeNull();
    });

    it("is refused in a field that holds its fewest rows", () => {
      expect(apply({ rowId: "b", type: "remove" }, { ...BLOCKS, minRows: 3 })).toEqual({
        refusal: "limit",
      });
    });

    it("is undone by putting the row back where it was, with its ids", () => {
      const { removed, rows } = written({ rowId: "b", type: "remove" });

      const restored = written({ type: "restore", ...removed! }, BLOCKS, rows);

      expect(restored.rows).toEqual(ROWS);
      expect(restored.newRowId).toBe("b");
    });

    it("is not undone after a row that is gone, twice, into a full field or with a block the field does not take", () => {
      const { removed, rows } = written({ rowId: "b", type: "remove" });
      const restore = (given = removed!, into = rows, field = BLOCKS) =>
        apply({ type: "restore", ...given }, field, into);

      expect(restore(removed!, [ROWS[2] as StoredRow])).toEqual({ refusal: "changed" });
      expect(restore(removed!, ROWS)).toEqual({ refusal: "changed" });
      expect(restore(removed!, rows, { ...BLOCKS, maxRows: 2 })).toEqual({ refusal: "limit" });
      expect(restore({ after: "a", row: { blockType: "banner", id: "z" } })).toEqual({
        refusal: "changed",
      });
    });
  });

  describe("hiding and showing", () => {
    it("sets the field the project named on the row", () => {
      const hidden = written({ hidden: true, rowId: "a", type: "setVisibility" });
      const shown = written(
        { hidden: false, rowId: "a", type: "setVisibility" },
        BLOCKS,
        hidden.rows
      );

      expect(hidden.rows[0]).toEqual({ ...ROWS[0], _hidden: true });
      expect(shown.rows[0]).toEqual({ ...ROWS[0], _hidden: false });
      expect(
        written({ hidden: true, rowId: "x", type: "setVisibility" }, ARRAY, [{ id: "x" }]).rows
      ).toEqual([{ _hidden: true, id: "x" }]);
    });

    it("is refused for a block without that field, an array without it, and a project that named none", () => {
      const hide = (rowId: string, field = BLOCKS, rows = ROWS) =>
        apply({ hidden: true, rowId, type: "setVisibility" }, field, rows);

      expect(hide("c")).toEqual({ refusal: "not-editable" });
      expect(hide("x", { ...ARRAY, isHidableArray: false }, [{ id: "x" }])).toEqual({
        refusal: "not-editable",
      });
      expect(hide("a", { ...BLOCKS, visibilityField: null })).toEqual({ refusal: "not-editable" });
      expect(hide("gone")).toEqual({ refusal: "changed" });
    });
  });

  it("reads what to write from the operation the page posts, with the data of a template for an addition", () => {
    expect(rowWriteOf({ rowId: "a", type: "remove" })).toEqual({ rowId: "a", type: "remove" });
    expect(
      rowWriteOf(
        { beside: "a", blockType: "hero", side: "after", templateId: "t-1", type: "add" },
        { title: "T" }
      )
    ).toEqual({ beside: "a", blockType: "hero", data: { title: "T" }, side: "after", type: "add" });
  });
});

describe("the id of a new row", () => {
  it("is shaped as the ids Payload gives its rows, and another one each time", () => {
    const ids = Array.from({ length: 50 }, () => newRowId());

    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{24}$/u);
    expect(new Set(ids).size).toBe(50);
  });

  it("begins with the time it was made at, as an ObjectId does", () => {
    expect(newRowId(0x65_00_00_00 * 1000).slice(0, 8)).toBe("65000000");
  });
});
