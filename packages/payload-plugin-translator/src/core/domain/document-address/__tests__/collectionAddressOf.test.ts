import { describe, expect, it } from "vitest";

import { TranslatorBug } from "../../../errors/index";
import { collectionAddressOf } from "../collectionAddressOf";

describe("the collection address of a document address", () => {
  it("answers the address of a collection document as it is", () => {
    const address = { kind: "collection", collection: "posts", id: "p1" } as const;
    expect(collectionAddressOf(address)).toBe(address);
  });

  it("refuses a global as a bug, naming it", () => {
    expect(() => collectionAddressOf({ kind: "global", global: "header" })).toThrow(TranslatorBug);
    expect(() => collectionAddressOf({ kind: "global", global: "header" })).toThrow(/header/u);
  });
});
