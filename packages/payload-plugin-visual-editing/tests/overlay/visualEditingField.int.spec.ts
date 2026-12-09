import { describe, expect, it } from "vitest";

import { applyVisualEditingField, visualEditingField } from "../../src/client/visualEditingField";

describe("the attributes of a field the page shows without a marker", () => {
  it("name the field of a collection document and ask the overlay to open it in the admin", () => {
    expect(visualEditingField({ collection: "posts", id: 12 }, "category")).toEqual({
      "data-ve-collection": "posts",
      "data-ve-doc-id": "12",
      "data-ve-kind": "collection",
      "data-ve-opens": "admin",
      "data-ve-path": "category",
    });
  });

  it("name a field of a global in a row by its key", () => {
    expect(
      visualEditingField({ global: "header" }, "nav.1.style", { key: "nav.r2.style" })
    ).toEqual({
      "data-ve-collection": "header",
      "data-ve-key": "nav.r2.style",
      "data-ve-kind": "global",
      "data-ve-opens": "admin",
      "data-ve-path": "nav.1.style",
    });
  });

  it("are set on an element of a page without React", () => {
    const select = document.createElement("select");

    applyVisualEditingField(select, { collection: "posts", id: "12" }, "category");

    expect(select.getAttribute("data-ve-path")).toBe("category");
    expect(select.getAttribute("data-ve-opens")).toBe("admin");
  });
});
