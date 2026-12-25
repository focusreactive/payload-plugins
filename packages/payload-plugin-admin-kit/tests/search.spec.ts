import { describe, expect, it, vi } from "vitest";

import { SEARCH_QUERY } from "../src/constants";
import { parseSearchQuery, searchHandler } from "../src/search/endpoint";
import { applyTopBar, searchWarnings } from "../src/topbar/config";
import { configReq } from "./viewer-list-memory";

vi.mock("../src/viewer-list", () => ({
  viewerList: (_req: unknown, { collection }: { collection: string }) => ({
    rows: () =>
      collection === "notes"
        ? new Promise<never>(() => undefined)
        : Promise.resolve({ docs: [{ id: 1 }], totalDocs: 1 }),
    documentHref: (id: string) => `/admin/collections/${collection}/${id}`,
  }),
}));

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

describe("searchHandler", () => {
  it("answers with the other sources when one never does", async () => {
    vi.useFakeTimers();
    const req = configReq({ collections: { products: { label: "Product" }, notes: {} } });
    const search = searchHandler({
      search: {
        sources: [
          { collection: "notes", fields: ["title"] },
          { collection: "products", fields: ["name"] },
        ],
      },
    })({ input: "meridian", req } as never);
    await vi.advanceTimersByTimeAsync(60_000);

    expect((await search).groups.map(({ group }) => group)).toEqual(["products"]);
    expect(req.payload.logger.error).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ msg: 'admin-kit: search failed for "notes"' })
    );
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });
});

describe("a search source's limit", () => {
  const withLimit = (limit?: number) => () =>
    applyTopBar({} as never, {
      search: { sources: [{ collection: "products", fields: ["name"], limit }] },
    });

  it("stops the start for anything but a whole number from 1", () => {
    for (const limit of [0, -1, 1.5, Number.NaN]) {
      expect(withLimit(limit), String(limit)).toThrow(/"products" asks for limit/u);
    }
    for (const limit of [undefined, 1, 25]) {
      expect(withLimit(limit), String(limit)).not.toThrow();
    }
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
