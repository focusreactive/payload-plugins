import type { PayloadRequest, Where } from "payload";
import { describe, expect, it, vi } from "vitest";

import {
  canReadGlobal,
  countAsViewer,
  countsByDay,
  findAsViewer,
  listWhere,
  presetWhere,
  queueHref,
  resolveQueue,
} from "../src/data.js";

type Call = Record<string, unknown>;
type CollectionStub = {
  versions?: { drafts?: boolean };
  admin?: { baseFilter?: () => Where; baseListFilter?: () => Where };
};

const fakeReq = ({
  collections = {},
  docs = [],
  totalDocs = 0,
  global,
}: {
  collections?: Record<string, CollectionStub>;
  docs?: unknown[];
  totalDocs?: number;
  global?: () => unknown;
} = {}) => {
  const calls: { op: string; args: Call }[] = [];
  const req = {
    user: { id: "u1", collection: "users" },
    locale: "en",
    fallbackLocale: false,
  } as unknown as PayloadRequest & { calls: typeof calls };
  // Payload's createLocalReq writes both onto the request it is handed, on every call.
  const writeLocale = (args: Call) => {
    Object.assign(req, { locale: args.locale ?? "en", fallbackLocale: args.fallbackLocale });
  };
  const payload = {
    collections: Object.fromEntries(
      Object.entries(collections).map(([slug, config]) => [
        slug,
        {
          config: {
            ...config,
            admin: { pagination: { defaultLimit: 10 }, ...config.admin },
          },
        },
      ])
    ),
    find: vi.fn(async (args: Call) => {
      calls.push({ op: "find", args });
      await Promise.resolve();
      writeLocale(args);
      return { docs, totalDocs };
    }),
    count: vi.fn(async (args: Call) => {
      calls.push({ op: "count", args });
      await Promise.resolve();
      writeLocale(args);
      return { totalDocs };
    }),
    findGlobal: vi.fn(async (args: Call) => {
      calls.push({ op: "findGlobal", args });
      return global ? global() : {};
    }),
  };
  Object.assign(req, { payload, calls });
  return req;
};

const forced = (req: PayloadRequest) => ({
  overrideAccess: false,
  req,
  user: req.user,
  locale: "en",
  fallbackLocale: false,
});

describe("findAsViewer", () => {
  it("forces the viewer's access and the request's own locale over the caller's", async () => {
    const req = fakeReq();
    await findAsViewer(req, { collection: "pages", limit: 5 });
    expect(req.calls[0]?.args).toMatchObject({ collection: "pages", limit: 5, ...forced(req) });
  });

  it("leaves the request's locale and fallbackLocale as they were after parallel reads", async () => {
    const req = fakeReq();
    await Promise.all([
      findAsViewer(req, { collection: "pages" }),
      countAsViewer(req, { collection: "pages" }),
    ]);
    expect(req.locale).toBe("en");
    expect(req.fallbackLocale).toBe(false);
    for (const call of req.calls) {
      expect(call.args).toMatchObject({ locale: "en", fallbackLocale: false });
    }
  });
});

describe("listWhere", () => {
  const mine: Where = { author: { equals: "u1" } };
  const where: Where = { _status: { equals: "draft" } };

  it("returns the caller's where when the collection has no base filter", async () => {
    const req = fakeReq({ collections: { pages: {} } });
    expect(await listWhere(req, "pages", where)).toEqual(where);
    expect(await listWhere(req, "pages")).toBeUndefined();
  });

  it("adds baseFilter or baseListFilter to the caller's where", async () => {
    for (const admin of [{ baseFilter: () => mine }, { baseListFilter: () => mine }]) {
      const req = fakeReq({ collections: { pages: { admin } } });
      expect(await listWhere(req, "pages", where)).toEqual({ and: [where, mine] });
      expect(await listWhere(req, "pages")).toEqual({ and: [mine] });
    }
  });

  it("calls the base filter the way the list view does", async () => {
    const baseFilter = vi.fn(() => mine);
    const req = fakeReq({ collections: { pages: { admin: { baseFilter } } } });
    await listWhere(req, "pages");
    expect(baseFilter).toHaveBeenCalledWith({ limit: 10, page: 0, req, sort: undefined });
  });
});

describe("countAsViewer", () => {
  it("reads drafts with find and returns totalDocs on a collection with drafts", async () => {
    const req = fakeReq({ collections: { pages: { versions: { drafts: true } } }, totalDocs: 7 });
    expect(await countAsViewer(req, { collection: "pages" })).toBe(7);
    expect(req.calls).toHaveLength(1);
    expect(req.calls[0]).toMatchObject({
      op: "find",
      args: { collection: "pages", draft: true, limit: 1, depth: 0, ...forced(req) },
    });
  });

  it("uses count on a collection without drafts", async () => {
    const req = fakeReq({ collections: { tags: {} }, totalDocs: 3 });
    expect(await countAsViewer(req, { collection: "tags" })).toBe(3);
    expect(req.calls[0]).toMatchObject({
      op: "count",
      args: { collection: "tags", ...forced(req) },
    });
  });

  it("counts what the list shows, base filter included", async () => {
    const mine: Where = { author: { equals: "u1" } };
    const req = fakeReq({ collections: { tags: { admin: { baseFilter: () => mine } } } });
    await countAsViewer(req, { collection: "tags" });
    expect(req.calls[0]?.args.where).toEqual({ and: [mine] });
  });
});

describe("queueHref", () => {
  it("links the collection's list with the encoded preset id under the admin route", () => {
    expect(queueHref("/admin", "pages", 7)).toBe("/admin/collections/pages?preset=7");
    expect(queueHref("/cms", "pages", "a b/1")).toBe("/cms/collections/pages?preset=a%20b%2F1");
  });
});

describe("presetWhere", () => {
  it("matches the shared presets with the queue's title on its collection", () => {
    expect(presetWhere({ collection: "pages", preset: "In review" })).toEqual({
      and: [
        { title: { equals: "In review" } },
        { relatedCollection: { equals: "pages" } },
        { isShared: { equals: true } },
      ],
    });
  });
});

describe("resolveQueue", () => {
  it("asks for shared presets with the title on the collection, oldest first, as the viewer", async () => {
    const req = fakeReq({
      collections: { pages: {} },
      docs: [{ id: 4, where: { _status: { equals: "draft" } } }],
    });
    const queue = await resolveQueue(req, { collection: "pages", preset: "In review" });
    expect(queue).toEqual({ presetId: 4, where: { _status: { equals: "draft" } } });
    expect(req.calls[0]?.args).toMatchObject({
      collection: "payload-query-presets",
      where: {
        and: [
          { title: { equals: "In review" } },
          { relatedCollection: { equals: "pages" } },
          { isShared: { equals: true } },
        ],
      },
      sort: "createdAt",
      limit: 1,
      pagination: false,
      ...forced(req),
    });
  });

  it("returns undefined when no shared preset carries the title", async () => {
    const req = fakeReq({ collections: { pages: {} } });
    expect(await resolveQueue(req, { collection: "pages", preset: "Missing" })).toBeUndefined();
  });
});

describe("canReadGlobal", () => {
  it("is true when findGlobal returns a document", async () => {
    const req = fakeReq({ global: () => ({ id: 1, title: "Header" }) });
    expect(await canReadGlobal(req, "header")).toBe(true);
    expect(req.calls[0]).toMatchObject({
      op: "findGlobal",
      args: { slug: "header", depth: 0, disableErrors: true, ...forced(req) },
    });
  });

  it("is true for a readable global that was never saved", async () => {
    expect(await canReadGlobal(fakeReq({ global: () => ({}) }), "header")).toBe(true);
  });

  it("is false when the read matches no row or is refused", async () => {
    expect(await canReadGlobal(fakeReq({ global: () => null }), "header")).toBe(false);
  });

  it("lets a failing read reject instead of hiding it as unreadable", async () => {
    const failing = fakeReq({
      global: () => {
        throw new Error("database is down");
      },
    });
    await expect(canReadGlobal(failing, "header")).rejects.toThrow("database is down");
  });
});

describe("countsByDay", () => {
  it("returns every day of the range, zeros included, oldest first", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T15:00:00Z"));
    try {
      const req = fakeReq({ collections: { tags: {} } });
      const days = await countsByDay(req, { collection: "tags", days: 3 });
      expect(days).toEqual([
        { date: "2026-11-29", count: 0 },
        { date: "2026-11-30", count: 0 },
        { date: "2026-12-01", count: 0 },
      ]);
      expect(req.calls.map((call) => call.args.where)).toEqual([
        {
          and: [
            {
              createdAt: {
                greater_than_equal: "2026-11-29T00:00:00.000Z",
                less_than: "2026-11-30T00:00:00.000Z",
              },
            },
          ],
        },
        expect.anything(),
        expect.anything(),
      ]);
    } finally {
      vi.useRealTimers();
    }
  });
});
