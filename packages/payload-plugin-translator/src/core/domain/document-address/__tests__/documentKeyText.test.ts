import { describe, expect, it } from "vitest";

import { documentKeyText } from "../documentKeyText.js";

describe("the key text of a document", () => {
  it("is the same for the same document and differs for any other", () => {
    const post = { kind: "collection", collection: "posts", id: "1" } as const;
    const texts = [
      documentKeyText(post),
      documentKeyText({ kind: "collection", collection: "posts", id: "2" }),
      documentKeyText({ kind: "collection", collection: "header", id: "global" }),
      documentKeyText({ kind: "global", global: "header" }),
    ];
    expect(documentKeyText({ ...post })).toBe(texts[0]);
    expect(new Set(texts).size).toBe(4);
  });
});
