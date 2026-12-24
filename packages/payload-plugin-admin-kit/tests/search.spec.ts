import { describe, expect, it } from "vitest";

import { SEARCH_QUERY } from "../src/constants";
import { parseSearchQuery } from "../src/search/endpoint";
import { searchWarnings } from "../src/topbar/config";

const collections = {
  quoteRequests: {
    config: {
      slug: "quoteRequests",
      labels: { plural: "Quote requests", singular: "Quote request" },
      admin: { useAsTitle: "company" },
      flattenedFields: [{ name: "company" }, { name: "fullName" }, { name: "email" }],
    },
  },
  products: {
    config: {
      slug: "products",
      labels: { plural: "Products", singular: "Product" },
      admin: { useAsTitle: "name" },
      flattenedFields: [{ name: "name" }, { name: "category" }, { name: "stageImage" }],
    },
  },
};

describe("parseSearchQuery", () => {
  it("trims the query, cuts it at the limit and reads anything but one string as empty", () => {
    expect(parseSearchQuery({ q: "  meridian " })).toBe("meridian");
    expect(parseSearchQuery({ q: "x".repeat(150) })).toHaveLength(SEARCH_QUERY.max);
    expect(parseSearchQuery({ q: ["a", "b"] })).toBe("");
    expect(parseSearchQuery({ q: { like: "a" } })).toBe("");
    expect(parseSearchQuery(undefined)).toBe("");
  });
});

describe("searchWarnings", () => {
  it("names an unknown collection, an unknown field and a limit over 10", () => {
    const config = {
      collections: Object.values(collections).map((collection) => collection.config),
    } as never;

    const warnings = searchWarnings(config, {
      search: {
        sources: [
          { collection: "missing", fields: ["title"] },
          { collection: "products", fields: ["name", "sku"], limit: 25 },
          { collection: "quoteRequests", fields: ["company"] },
        ],
      },
    });

    expect(warnings).toEqual([
      expect.stringContaining('"missing"'),
      expect.stringContaining('"sku"'),
      expect.stringContaining("limit 25"),
    ]);
  });
});
