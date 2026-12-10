import { describe, expect, it } from "vitest";

import { CollectionAddressSchema, GlobalAddressSchema } from "../documentAddress.js";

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

describe("GlobalAddressSchema", () => {
  it("reads the path param into a global address", () => {
    expect(GlobalAddressSchema.parse({ global_slug: "header" })).toEqual({
      kind: "global",
      global: "header",
    });
  });

  it("refuses a missing or empty slug", () => {
    expect(GlobalAddressSchema.safeParse({}).success).toBe(false);
    expect(GlobalAddressSchema.safeParse({ global_slug: "" }).success).toBe(false);
  });

  it("refuses any param it does not know, a collection's included", () => {
    expect(
      GlobalAddressSchema.safeParse({ global_slug: "header", collection_id: "1" }).success
    ).toBe(false);
    expect(
      GlobalAddressSchema.safeParse({ global_slug: "header", collection_slug: "posts" }).success
    ).toBe(false);
  });
});
