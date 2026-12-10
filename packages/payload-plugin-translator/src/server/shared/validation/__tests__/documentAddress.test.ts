import { describe, expect, it } from "vitest";

import { CollectionAddressSchema } from "../documentAddress.js";

describe("CollectionAddressSchema", () => {
  it("reads the path params into a collection address", () => {
    expect(
      CollectionAddressSchema.parse({ collection_slug: "posts", collection_id: "42" })
    ).toEqual({ kind: "collection", collection: "posts", id: "42" });
  });

  it("normalizes a numeric id to a string", () => {
    expect(CollectionAddressSchema.parse({ collection_slug: "posts", collection_id: 42 })).toEqual({
      kind: "collection",
      collection: "posts",
      id: "42",
    });
  });

  it("refuses a missing or empty slug", () => {
    expect(CollectionAddressSchema.safeParse({ collection_id: "42" }).success).toBe(false);
    expect(
      CollectionAddressSchema.safeParse({ collection_slug: "", collection_id: "42" }).success
    ).toBe(false);
  });

  it("refuses a missing id", () => {
    expect(CollectionAddressSchema.safeParse({ collection_slug: "posts" }).success).toBe(false);
  });

  it("refuses a param it does not know", () => {
    expect(
      CollectionAddressSchema.safeParse({
        collection_slug: "posts",
        collection_id: "42",
        global_slug: "header",
      }).success
    ).toBe(false);
  });
});
