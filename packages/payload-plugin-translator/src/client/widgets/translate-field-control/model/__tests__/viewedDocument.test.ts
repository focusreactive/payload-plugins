import { describe, expect, it } from "vitest";

import type { DocumentAddress } from "../../../../entities/translation/index.js";
import { isListed, viewedDocument } from "../viewedDocument.js";

const HEADER = { autoTranslate: null, label: "Header", drafts: false };

describe("the document an edit view shows", () => {
  it("is a saved collection document once it has an id", () => {
    expect(viewedDocument({ collectionSlug: "pages", id: 7 })).toEqual({
      state: "saved",
      address: { kind: "collection", collection: "pages", id: "7" },
    });
  });

  it.each([
    ["no id", { collectionSlug: "pages" }],
    ["a null id", { collectionSlug: "pages", id: null }],
  ])("is unsaved for a collection document with %s", (_, info) => {
    expect(viewedDocument(info)).toEqual({ state: "unsaved" });
  });

  it("is a saved global once its read data carries an id, though Payload gives a global none of its own", () => {
    expect(viewedDocument({ globalSlug: "header", data: { id: 1 } })).toEqual({
      state: "saved",
      address: { kind: "global", global: "header" },
    });
  });

  it.each([
    ["empty data", { globalSlug: "header", data: {} }],
    ["a null id in its data", { globalSlug: "header", data: { id: null } }],
    ["no data", { globalSlug: "header" }],
  ])("is unsaved for a global with %s", (_, info) => {
    expect(viewedDocument(info)).toEqual({ state: "unsaved" });
  });

  it("is none for a view of neither", () => {
    expect(viewedDocument({})).toEqual({ state: "none" });
    expect(viewedDocument({ id: 1, data: { id: 1 } })).toEqual({ state: "none" });
  });

  it("reads a collection by its id and ignores the data", () => {
    expect(viewedDocument({ collectionSlug: "pages", data: { id: 1 } })).toEqual({
      state: "unsaved",
    });
  });
});

describe("whether the plugin lists a saved document", () => {
  const header: DocumentAddress = { kind: "global", global: "header" };

  it("is yes for a global the plugin lists", () => {
    expect(isListed(header, { header: HEADER })).toBe(true);
  });

  it("is no for a global the plugin does not list", () => {
    expect(isListed(header, {})).toBe(false);
  });

  it("looks at no list for a collection document", () => {
    expect(isListed({ kind: "collection", collection: "header", id: "1" }, {})).toBe(true);
  });
});
