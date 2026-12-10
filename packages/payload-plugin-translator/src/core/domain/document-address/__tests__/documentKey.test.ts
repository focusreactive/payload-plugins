import { describe, expect, it } from "vitest";

import { TranslatorBug } from "../../../errors/index.js";
import type { DocumentAddress } from "../DocumentAddress.types.js";
import { addressOfStoredKey, storedKeyOf } from "../documentKey.js";

const collection = (slug: string, id: string): DocumentAddress => ({
  kind: "collection",
  collection: slug,
  id,
});
const aGlobal = (slug: string): DocumentAddress => ({ kind: "global", global: slug });

const columnsOf = (address: DocumentAddress) => {
  const { slug, id } = storedKeyOf(address);
  return { slug, id };
};

describe("the stored key of a document", () => {
  it("keeps a collection document under its bare slug and its id", () => {
    expect(columnsOf(collection("posts", "p1"))).toEqual({ slug: "posts", id: "p1" });
  });

  it("keeps a global under global:<slug> with the fixed id global", () => {
    expect(columnsOf(aGlobal("header"))).toEqual({ slug: "global:header", id: "global" });
  });

  it("tells a collection header from the global header", () => {
    expect(columnsOf(collection("header", "h1"))).not.toEqual(columnsOf(aGlobal("header")));
  });

  it("tells a collection header document with the id global from the global header", () => {
    expect(columnsOf(collection("header", "global"))).not.toEqual(columnsOf(aGlobal("header")));
  });

  it("gives two documents of one collection two keys", () => {
    expect(columnsOf(collection("posts", "a"))).not.toEqual(columnsOf(collection("posts", "b")));
  });
});

describe("the address read back from a stored key", () => {
  it("reads a collection row back", () => {
    expect(addressOfStoredKey("posts", "p1")).toEqual(collection("posts", "p1"));
  });

  it("reads a global row back", () => {
    expect(addressOfStoredKey("global:header", "global")).toEqual(aGlobal("header"));
  });

  it.each([collection("posts", "p1"), collection("header", "global"), aGlobal("header")])(
    "round-trips %j",
    (address) => {
      const { slug, id } = storedKeyOf(address);
      expect(addressOfStoredKey(slug, id)).toEqual(address);
    }
  );

  it("throws a TranslatorBug on a global: slug whose id is not global", () => {
    expect(() => addressOfStoredKey("global:header", "h1")).toThrow(TranslatorBug);
  });
});
