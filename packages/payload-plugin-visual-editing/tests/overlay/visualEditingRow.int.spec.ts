import { describe, expect, it } from "vitest";

import {
  applyVisualEditingRow,
  readMarkedRow,
  visualEditingRow,
} from "../../src/client/visualEditingRow";
import { DATA_VE_PATH_ATTR } from "../../src/shared/protocol";

describe("visualEditingRow", () => {
  it("names the row of a collection document by the path of its field and its id", () => {
    expect(visualEditingRow({ collection: "pages", id: 7 }, "layout", "row-1")).toEqual({
      "data-ve-row": "row-1",
      "data-ve-row-collection": "pages",
      "data-ve-row-doc-id": "7",
      "data-ve-row-kind": "collection",
      "data-ve-row-path": "layout",
    });
  });

  it("names the row of a global without a document id", () => {
    expect(visualEditingRow({ global: "header" }, "navItems", "item-2")).toEqual({
      "data-ve-row": "item-2",
      "data-ve-row-collection": "header",
      "data-ve-row-kind": "global",
      "data-ve-row-path": "navItems",
    });
  });

  it("carries the locale of a row read in every locale", () => {
    const attrs = visualEditingRow({ global: "header" }, "navItems", "item-2", { locale: "de" });

    expect(attrs["data-ve-row-locale"]).toBe("de");
  });

  it("never makes the root of a row an edit target of a field", () => {
    expect(visualEditingRow({ global: "header" }, "navItems", "item-2")).not.toHaveProperty(
      DATA_VE_PATH_ATTR
    );
  });

  it("is read back from an element a page without React marked", () => {
    const section = document.createElement("section");

    applyVisualEditingRow(section, { collection: "pages", id: "7" }, "layout.2.items", "item-9");

    expect(readMarkedRow(section)).toEqual({
      collectionSlug: "pages",
      docId: "7",
      kind: "collection",
      path: "layout.2.items",
      rowId: "item-9",
    });
  });

  it("reads nothing from an element that names no row", () => {
    const section = document.createElement("section");
    section.setAttribute("data-ve-row", "row-1");

    expect(readMarkedRow(section)).toBeNull();
  });
});
