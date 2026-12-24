import { describe, expect, it } from "vitest";

import {
  applyVisualEditingRow,
  applyVisualEditingRows,
  readMarkedRow,
  readMarkedRows,
  visualEditingRow,
  visualEditingRows,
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

  it("carries the key of a list inside a row, the ids of the rows around it, and reads it back", () => {
    const owner = { global: "header" };
    const element = document.createElement("li");

    applyVisualEditingRow(element, owner, "navItems.1.links", "link-3", {
      key: "navItems.item-2.links",
    });

    expect(element.getAttribute("data-ve-row-key")).toBe("navItems.item-2.links");
    expect(readMarkedRow(element)).toMatchObject({
      key: "navItems.item-2.links",
      path: "navItems.1.links",
      rowId: "link-3",
    });

    applyVisualEditingRow(element, owner, "navItems.1.links", "link-3");
    expect(element.hasAttribute("data-ve-row-key")).toBe(false);
    expect(readMarkedRow(element)).not.toHaveProperty("key");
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

  it("marks the placeholder a site renders for a hidden row, which is a row as any other", () => {
    const attrs = visualEditingRow({ collection: "pages", id: 7 }, "layout", "row-1", {
      hidden: true,
    });
    const placeholder = document.createElement("div");
    applyVisualEditingRow(placeholder, { collection: "pages", id: 7 }, "layout", "row-1", {
      hidden: true,
    });

    expect(attrs["data-ve-row-hidden"]).toBe("");
    expect(placeholder.hasAttribute("data-ve-row-hidden")).toBe(true);
    expect(readMarkedRow(placeholder)).toMatchObject({ path: "layout", rowId: "row-1" });
  });

  it("marks a row that is shown as no placeholder, also an element that was one before", () => {
    const element = document.createElement("section");
    applyVisualEditingRow(element, { collection: "pages", id: 7 }, "layout", "row-1", {
      hidden: true,
    });

    applyVisualEditingRow(element, { collection: "pages", id: 7 }, "layout", "row-1");

    expect(element.hasAttribute("data-ve-row-hidden")).toBe(false);
    expect(visualEditingRow({ collection: "pages", id: 7 }, "layout", "row-1")).not.toHaveProperty(
      "data-ve-row-hidden"
    );
  });

  it("reads nothing from an element that names no row", () => {
    const section = document.createElement("section");
    section.setAttribute("data-ve-row", "row-1");

    expect(readMarkedRow(section)).toBeNull();
  });
});

describe("visualEditingRows", () => {
  it("names the field of rows an element holds, by its document and its path", () => {
    expect(visualEditingRows({ collection: "pages", id: 7 }, "layout")).toEqual({
      "data-ve-rows": "layout",
      "data-ve-rows-collection": "pages",
      "data-ve-rows-doc-id": "7",
      "data-ve-rows-kind": "collection",
    });
  });

  it("carries the key of a field inside rows and the locale of one read in every locale", () => {
    const attrs = visualEditingRows({ global: "header" }, "groups.1.links", {
      key: "groups.g-2.links",
      locale: "de",
    });

    expect(attrs).toEqual({
      "data-ve-rows": "groups.1.links",
      "data-ve-rows-collection": "header",
      "data-ve-rows-key": "groups.g-2.links",
      "data-ve-rows-kind": "global",
      "data-ve-rows-locale": "de",
    });
  });

  it("makes its element neither a row nor an edit target of a field", () => {
    const attrs = visualEditingRows({ global: "header" }, "navItems");

    expect(attrs).not.toHaveProperty(DATA_VE_PATH_ATTR);
    expect(attrs).not.toHaveProperty("data-ve-row");
  });

  it("is read back from an element a page without React marked", () => {
    const list = document.createElement("ul");

    applyVisualEditingRows(list, { collection: "pages", id: "7" }, "layout.2.items", {
      key: "layout.grid.items",
    });

    expect(readMarkedRows(list)).toEqual({
      collectionSlug: "pages",
      docId: "7",
      key: "layout.grid.items",
      kind: "collection",
      path: "layout.2.items",
    });
  });

  it("reads nothing from an element that names no document", () => {
    const list = document.createElement("ul");
    list.setAttribute("data-ve-rows", "layout");

    expect(readMarkedRows(list)).toBeNull();
  });
});
