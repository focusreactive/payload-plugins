import { describe, expect, it } from "vitest";

import { searchEndpoint } from "../src/search/endpoint.js";
import { searchWarnings } from "../src/topbar/config.js";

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

describe("searchEndpoint", () => {
  it("is a GET on the kit's search path", () => {
    const endpoint = searchEndpoint({});

    expect(endpoint.method).toBe("get");
    expect(endpoint.path).toBe("/admin-kit/search");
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
