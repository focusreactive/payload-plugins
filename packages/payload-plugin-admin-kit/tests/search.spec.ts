import { Forbidden, type PayloadRequest } from "payload";
import { describe, expect, it, vi } from "vitest";

import { searchEndpoint } from "../src/search/endpoint.js";
import { searchWarnings } from "../src/topbar/config.js";
import type { AdminKitOptions, SearchResponse } from "../src/types.js";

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

type Find = (args: Record<string, unknown>) => Promise<{ docs: Record<string, unknown>[] }>;

const request = ({
  find,
  q,
  user = { id: 1, collection: "users", role: "sales" },
}: {
  find: Find;
  q?: string;
  user?: Record<string, unknown> | null;
}) =>
  ({
    user,
    searchParams: new URLSearchParams(q === undefined ? "" : { q }),
    i18n: { language: "en", fallbackLanguage: "en", t: (key: string) => key },
    payload: {
      collections,
      config: { admin: { user: "users" }, routes: { admin: "/admin" } },
      find: vi.fn(find),
      logger: { error: vi.fn() },
    },
  }) as unknown as PayloadRequest;

const options: AdminKitOptions = {
  search: {
    sources: [
      { collection: "quoteRequests", fields: ["company", "fullName", "email"], subtitle: "email" },
      {
        collection: "products",
        fields: ["name"],
        subtitle: "category",
        image: "stageImage.image",
        roles: ["sales"],
      },
    ],
  },
};

const run = async (req: PayloadRequest, given: AdminKitOptions = options) => {
  const response = await searchEndpoint(given).handler(req);
  return { status: response.status, body: (await response.json()) as SearchResponse };
};

describe("searchEndpoint", () => {
  it("is a GET on the kit's search path", () => {
    const endpoint = searchEndpoint(options);

    expect(endpoint.method).toBe("get");
    expect(endpoint.path).toBe("/admin-kit/search");
  });

  it("answers 401 without a signed-in admin user", async () => {
    const find = vi.fn<Find>(async () => ({ docs: [] }));

    const anonymous = await run(request({ find, q: "meridian", user: null }));
    const customer = await run(
      request({ find, q: "meridian", user: { id: 2, collection: "customers" } })
    );

    expect(anonymous.status).toBe(401);
    expect(customer.status).toBe(401);
    expect(find).not.toHaveBeenCalled();
  });

  it("returns no groups for a query under two characters, and reads nothing", async () => {
    const find = vi.fn<Find>(async () => ({ docs: [] }));

    const { status, body } = await run(request({ find, q: " m " }));

    expect(status).toBe(200);
    expect(body).toEqual({ groups: [] });
    expect(find).not.toHaveBeenCalled();
  });

  it("reads each source as the viewer with a where built only from its configured fields", async () => {
    const find = vi.fn<Find>(async ({ collection }) =>
      collection === "quoteRequests"
        ? { docs: [{ id: 7, company: "Marble House", email: "a@example.com" }] }
        : {
            docs: [
              {
                id: 3,
                name: "Meridian 2",
                category: "Espresso machines",
                stageImage: { image: { url: "/media/m2.png", alt: "Meridian 2 front" } },
              },
            ],
          }
    );
    const req = request({ find, q: "meridian" });

    const { body } = await run(req);

    expect(req.payload.find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "quoteRequests",
        where: {
          or: [
            { company: { like: "meridian" } },
            { fullName: { like: "meridian" } },
            { email: { like: "meridian" } },
          ],
        },
        overrideAccess: false,
        req,
        user: req.user,
        depth: 0,
        limit: 10,
        select: { company: true, email: true },
      })
    );
    expect(req.payload.find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "products",
        where: { or: [{ name: { like: "meridian" } }] },
        overrideAccess: false,
        depth: 1,
        select: { name: true, category: true, stageImage: { image: true } },
      })
    );
    expect(body.groups).toEqual([
      {
        group: "quoteRequests",
        label: "Quote requests",
        items: [
          {
            id: "7",
            title: "Marble House",
            subtitle: "a@example.com",
            href: "/admin/collections/quoteRequests/7",
          },
        ],
      },
      {
        group: "products",
        label: "Products",
        items: [
          {
            id: "3",
            title: "Meridian 2",
            subtitle: "Espresso machines",
            image: { src: "/media/m2.png", alt: "Meridian 2 front" },
            href: "/admin/collections/products/3",
          },
        ],
      },
    ]);
  });

  it("drops a source the viewer cannot read and keeps the others", async () => {
    const find = vi.fn<Find>(async ({ collection }) => {
      if (collection === "quoteRequests") {
        throw new Forbidden();
      }
      return { docs: [{ id: 3, name: "Meridian 2" }] };
    });
    const req = request({ find, q: "meridian" });

    const { status, body } = await run(req);

    expect(status).toBe(200);
    expect(body.groups.map((group) => group.group)).toEqual(["products"]);
    expect(req.payload.logger.error).not.toHaveBeenCalled();
  });

  it("logs and drops a source whose read fails for another reason", async () => {
    const find = vi.fn<Find>(async ({ collection }) => {
      if (collection === "products") {
        throw new Error("database is down");
      }
      return { docs: [{ id: 7, company: "Marble House" }] };
    });
    const req = request({ find, q: "meridian" });

    const { body } = await run(req);

    expect(body.groups.map((group) => group.group)).toEqual(["quoteRequests"]);
    expect(req.payload.logger.error).toHaveBeenCalledTimes(1);
  });

  it("skips a source whose roles exclude the viewer", async () => {
    const find = vi.fn<Find>(async () => ({ docs: [{ id: 1, company: "Marble House" }] }));
    const req = request({
      find,
      q: "meridian",
      user: { id: 4, collection: "users", role: "editor" },
    });

    const { body } = await run(req);

    expect(find).toHaveBeenCalledTimes(1);
    expect(find).toHaveBeenCalledWith(expect.objectContaining({ collection: "quoteRequests" }));
    expect(body.groups.map((group) => group.group)).toEqual(["quoteRequests"]);
  });

  it("caps a source's limit at 10 and truncates the query at 80 characters", async () => {
    const find = vi.fn<Find>(async () => ({ docs: [] }));
    const long = "a".repeat(120);
    const req = request({ find, q: long });

    await run(req, {
      search: { sources: [{ collection: "quoteRequests", fields: ["company"], limit: 50 }] },
    });

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        limit: 10,
        where: { or: [{ company: { like: "a".repeat(80) } }] },
      })
    );
  });

  it("leaves out a group with no matches and a source on an unknown collection", async () => {
    const find = vi.fn<Find>(async () => ({ docs: [] }));
    const req = request({ find, q: "meridian" });

    const { body } = await run(req, {
      search: {
        sources: [
          { collection: "quoteRequests", fields: ["company"] },
          { collection: "missing", fields: ["title"] },
        ],
      },
    });

    expect(body.groups).toEqual([]);
    expect(find).toHaveBeenCalledTimes(1);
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
