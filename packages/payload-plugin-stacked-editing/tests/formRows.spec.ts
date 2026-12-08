import type { FormState } from "payload";
import { describe, expect, it } from "vitest";

import {
  blockTypeOf,
  keepFirstRows,
  openRowsOf,
  openRowsSignature,
  rowPathsOf,
  rowCountOf,
  withRowCollapsed,
} from "../src/lib/formRows.js";
import type { RowLevel } from "../src/lib/resolveRowChain.js";

const fields = {
  layout: {
    rows: [
      { id: "a", blockType: "hero" },
      { id: "b", blockType: "cta" },
    ],
  },
  "layout.0.title": { value: "Welcome" },
  "layout.0.count": { value: 3 },
  "layout.0.items": { rows: [{ id: "c" }] },
  "layout.0.items.0.label": { value: "Deep" },
  "layout.1.blockType": { value: "fallback" },
} as unknown as FormState;

const level = (rowPath: string, fieldPath: string, rowIndex: number) =>
  ({ rowPath, fieldPath, rowIndex }) as unknown as RowLevel;

describe("form row helpers", () => {
  it("reads block types from the rows, falling back to the blockType field", () => {
    expect(blockTypeOf(fields, { fieldPath: "layout", rowIndex: 1, rowPath: "layout.1" })).toBe(
      "cta"
    );
    expect(blockTypeOf(fields, { fieldPath: "other", rowIndex: 1, rowPath: "layout.1" })).toBe(
      "fallback"
    );
    expect(rowCountOf(fields, "layout")).toBe(2);
  });

  it("collapses one row and leaves the others", () => {
    expect(withRowCollapsed([{ id: "a" }, { id: "b" }], "b")).toEqual([
      { id: "a" },
      { id: "b", collapsed: true },
    ]);
  });

  it("signs the rows and direct text values along the open path only", () => {
    const signature = openRowsSignature(fields, "layout.0.items.0");
    expect(signature).toContain("layout=a:hero,b:cta");
    expect(signature).toContain("layout.0.title=Welcome");
    expect(signature).toContain("layout.0.count=3");
    expect(signature).toContain("layout.0.items.0.label=Deep");
    expect(signature).not.toContain("layout.1.blockType");
    expect(openRowsSignature(fields, undefined)).toBe("");
  });

  const openHeroItem = [
    { blockType: "hero", fieldWithinParentRow: "layout", id: "a" },
    { fieldWithinParentRow: "items", id: "c" },
  ];

  it("remembers each open row by its id, its block type and its field inside the parent row", () => {
    const levels = [level("layout.0", "layout", 0), level("layout.0.items.0", "layout.0.items", 0)];

    expect(openRowsOf(levels, [{ blockType: "hero", id: "a" }, { id: "c" }])).toEqual(openHeroItem);
  });

  it("finds the open rows where the form holds them now", () => {
    expect(rowPathsOf(fields, openHeroItem)).toEqual(["layout.0", "layout.0.items.0"]);
  });

  it("follows an open row that moved, with the rows open inside it", () => {
    const moved = {
      layout: {
        rows: [
          { id: "b", blockType: "cta" },
          { id: "a", blockType: "hero" },
        ],
      },
      "layout.1.items": { rows: [{ id: "x" }, { id: "c" }] },
    } as unknown as FormState;

    expect(rowPathsOf(moved, openHeroItem)).toEqual(["layout.1", "layout.1.items.1"]);
  });

  it("stops at a row that is gone or whose block type changed", () => {
    const withoutTheItem = {
      ...fields,
      "layout.0.items": { rows: [{ id: "x" }] },
    } as unknown as FormState;
    const withAnotherBlock = {
      layout: { rows: [{ id: "a", blockType: "cta" }] },
    } as unknown as FormState;
    const withoutTheRow = {
      layout: { rows: [{ id: "b", blockType: "cta" }] },
    } as unknown as FormState;

    expect(rowPathsOf(withoutTheItem, openHeroItem)).toEqual(["layout.0"]);
    expect(rowPathsOf(withAnotherBlock, openHeroItem)).toEqual([]);
    expect(rowPathsOf(withoutTheRow, openHeroItem)).toEqual([]);
  });

  it("keeps the first panels, or none", () => {
    expect(keepFirstRows(openHeroItem, 1)).toEqual([openHeroItem[0]]);
    expect(keepFirstRows(openHeroItem, 0)).toBeNull();
  });
});
