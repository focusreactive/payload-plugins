import type { PayloadRequest, Where } from "payload";
import { describe, expect, it, vi } from "vitest";

import { AggregateLimitError, aggregate, bucketFor, readRange } from "../src/data.js";
import type { Range } from "../src/types.js";

type Call = Record<string, unknown>;
type Doc = Record<string, unknown>;
type FieldStub = Record<string, unknown>;
type CollectionStub = {
  drafts?: boolean;
  useAsTitle?: string;
  fields?: FieldStub[];
  docs?: Doc[];
  forbidden?: boolean;
  failing?: boolean;
  baseFilter?: () => Where;
};

const fakeReq = ({
  collections = {},
  query = {},
  custom = {},
  count = () => 0,
  distinct = [],
}: {
  collections?: Record<string, CollectionStub>;
  query?: Record<string, unknown>;
  custom?: Record<string, unknown>;
  count?: (args: Call) => number;
  distinct?: unknown[];
} = {}) => {
  const calls: { op: string; args: Call }[] = [];
  const stub = (slug: unknown) => collections[String(slug)] ?? {};
  const payload = {
    config: { custom },
    collections: Object.fromEntries(
      Object.entries(collections).map(([slug, config]) => [
        slug,
        {
          config: {
            slug,
            versions: config.drafts ? { drafts: true } : undefined,
            flattenedFields: config.fields ?? [],
            admin: {
              useAsTitle: config.useAsTitle ?? "id",
              baseFilter: config.baseFilter,
              pagination: { defaultLimit: 10 },
            },
          },
        },
      ])
    ),
    find: vi.fn(async (args: Call) => {
      calls.push({ op: "find", args });
      await Promise.resolve();
      const config = stub(args.collection);
      if (config.forbidden) {
        throw Object.assign(new Error("Forbidden"), { status: 403 });
      }
      if (config.failing) {
        throw new Error("Connection lost");
      }
      const docs = config.docs ?? [];
      const ids = ((args.where as { id?: { in?: unknown[] } } | undefined)?.id?.in ?? []).map(
        String
      );
      const picked = ids.length > 0 ? docs.filter((doc) => ids.includes(String(doc.id))) : docs;
      const limited = typeof args.limit === "number" ? picked.slice(0, args.limit) : picked;
      return { docs: limited, totalDocs: count(args) };
    }),
    count: vi.fn(async (args: Call) => {
      calls.push({ op: "count", args });
      await Promise.resolve();
      return { totalDocs: count(args) };
    }),
    findDistinct: vi.fn(async (args: Call) => {
      calls.push({ op: "findDistinct", args });
      await Promise.resolve();
      return { values: distinct.map((value) => ({ [String(args.field)]: value })) };
    }),
  };
  const req = {
    user: { id: "u1", collection: "users" },
    locale: "en",
    fallbackLocale: false,
    query,
    payload,
    i18n: { language: "en", t: (key: string) => key },
  } as unknown as PayloadRequest;
  return Object.assign(req, { calls });
};

const callsOf = (req: PayloadRequest) =>
  (req as unknown as { calls: { op: string; args: Call }[] }).calls;

const now = new Date("2026-12-02T15:30:00Z");

const range = (days: number): Range =>
  readRange(fakeReq({ query: { range: String(days) } }), undefined, now);

const at = (iso: string) => `${iso}T10:00:00.000Z`;

const missing = (args: Call) => String(JSON.stringify(args.where)).includes('"exists":false');

describe("readRange", () => {
  it("ends the window at the end of today in UTC and puts an equal window before it", () => {
    expect(range(7)).toEqual({
      days: 7,
      from: new Date("2026-11-26T00:00:00Z"),
      to: new Date("2026-12-03T00:00:00Z"),
      previous: { from: new Date("2026-11-19T00:00:00Z"), to: new Date("2026-11-26T00:00:00Z") },
    });
  });

  it("accepts only the configured ranges and falls back to the default", () => {
    expect(range(90).days).toBe(90);
    expect(range(365).days).toBe(30);
    expect(readRange(fakeReq({ query: { range: "abc" } }), undefined, now).days).toBe(30);
    expect(readRange(fakeReq(), undefined, now).days).toBe(30);
    expect(
      readRange(fakeReq({ query: { range: "14" } }), { ranges: [14, 28], defaultRange: 28 }, now)
        .days
    ).toBe(14);
    expect(
      readRange(fakeReq({ query: { range: "30" } }), { ranges: [14, 28], defaultRange: 28 }, now)
        .days
    ).toBe(28);
  });

  it("reads the ranges from the plugin options when none are passed", () => {
    const req = fakeReq({
      query: { range: "60" },
      custom: { adminKit: { dashboard: { ranges: [60], defaultRange: 60 } } },
    });
    expect(readRange(req, undefined, now).days).toBe(60);
  });
});

describe("bucketFor", () => {
  it("bins daily up to 30 days and weekly beyond", () => {
    expect(bucketFor(7)).toBe("day");
    expect(bucketFor(30)).toBe("day");
    expect(bucketFor(90)).toBe("week");
  });
});

describe("aggregate", () => {
  it("counts both windows, then reads once as the viewer, selecting only the fields it needs", async () => {
    const req = fakeReq({ collections: { quotes: { docs: [] } } });
    await aggregate(req, {
      collection: "quotes",
      date: "createdAt",
      range: range(7),
      compare: true,
      groupBy: "items.product",
      sum: "items.quantity",
    });
    const window = {
      createdAt: {
        greater_than_equal: "2026-11-19T00:00:00.000Z",
        less_than: "2026-12-03T00:00:00.000Z",
      },
    };
    expect(callsOf(req).map((call) => call.op)).toEqual(["count", "find"]);
    expect(callsOf(req)[0]?.args).toMatchObject({ overrideAccess: false, where: window });
    expect(callsOf(req)[1]?.args).toMatchObject({
      collection: "quotes",
      overrideAccess: false,
      user: req.user,
      req,
      depth: 0,
      pagination: false,
      limit: 10_001,
      select: { createdAt: true, items: { product: true, quantity: true } },
      where: window,
    });
  });

  it("counts a plain total without reading rows", async () => {
    const req = fakeReq({ collections: { quotes: {} }, count: () => 12 });
    const result = await aggregate(req, {
      collection: "quotes",
      date: "createdAt",
      range: range(7),
      compare: true,
    });
    expect(result).toMatchObject({ total: 12, previousTotal: 12 });
    expect(callsOf(req).map((call) => call.op)).toEqual(["count", "count"]);
  });

  it("counts by day with the previous window aligned bucket by bucket", async () => {
    const req = fakeReq({
      collections: {
        quotes: {
          docs: [
            { id: 1, createdAt: at("2026-11-26") },
            { id: 2, createdAt: at("2026-11-26") },
            { id: 3, createdAt: at("2026-12-02") },
            { id: 4, createdAt: at("2026-11-19") },
            { id: 5, createdAt: at("2026-11-25") },
          ],
        },
      },
    });
    const result = await aggregate(req, {
      collection: "quotes",
      date: "createdAt",
      range: range(7),
      bucket: "day",
      compare: true,
    });
    expect(result.mode).toBe("rows");
    expect(result.total).toBe(3);
    expect(result.previousTotal).toBe(2);
    expect(result.buckets).toHaveLength(7);
    expect(result.buckets?.[0]).toEqual({ start: "2026-11-26", value: 2, previous: 1 });
    expect(result.buckets?.[6]).toEqual({ start: "2026-12-02", value: 1, previous: 1 });
    expect(result.buckets?.[3]).toEqual({ start: "2026-11-29", value: 0, previous: 0 });
  });

  it("bins 90 days into weeks with a short last week", async () => {
    const req = fakeReq({
      collections: {
        quotes: {
          docs: [
            { id: 1, createdAt: at("2026-09-04") },
            { id: 2, createdAt: at("2026-12-02") },
          ],
        },
      },
    });
    const result = await aggregate(req, {
      collection: "quotes",
      date: "createdAt",
      range: range(90),
      bucket: "week",
    });
    expect(result.buckets).toHaveLength(13);
    expect(result.buckets?.[0]).toEqual({ start: "2026-09-04", value: 1 });
    expect(result.buckets?.[12]).toEqual({ start: "2026-11-27", value: 1 });
  });

  it("flattens array paths and counts a request once per product unless counting rows", async () => {
    const docs = [
      {
        id: 1,
        createdAt: at("2026-12-01"),
        items: [
          { product: "a", quantity: 2 },
          { product: "a", quantity: 1 },
          { product: "b", quantity: 5 },
        ],
      },
      { id: 2, createdAt: at("2026-12-01"), items: [{ product: "a", quantity: 4 }] },
    ];
    const req = fakeReq({ collections: { quotes: { docs } } });
    const args = {
      collection: "quotes",
      date: "createdAt",
      range: range(7),
      groupBy: "items.product",
    };
    const byDocument = await aggregate(req, args);
    expect(byDocument.groups).toEqual([
      { key: "a", label: "a", value: 2 },
      { key: "b", label: "b", value: 1 },
    ]);
    const byRow = await aggregate(req, { ...args, countBy: "row" });
    expect(byRow.groups?.map((group) => group.value)).toEqual([3, 1]);
    const units = await aggregate(req, { ...args, sum: "items.quantity" });
    expect(units.groups?.map((group) => [group.key, group.value])).toEqual([
      ["a", 7],
      ["b", 5],
    ]);
    expect(units.total).toBe(12);
  });

  it("labels select groups with their option labels and keeps per-group previous values", async () => {
    const req = fakeReq({
      collections: {
        quotes: {
          fields: [
            {
              name: "status",
              type: "select",
              options: [
                { label: "New", value: "new" },
                { label: { en: "Quoted" }, value: "quoted" },
              ],
            },
          ],
          docs: [
            { id: 1, createdAt: at("2026-12-01"), status: "new" },
            { id: 2, createdAt: at("2026-12-01"), status: "quoted" },
            { id: 3, createdAt: at("2026-12-01"), status: "quoted" },
            { id: 4, createdAt: at("2026-11-20"), status: "new" },
          ],
        },
      },
    });
    const result = await aggregate(req, {
      collection: "quotes",
      date: "createdAt",
      range: range(7),
      groupBy: "status",
      compare: true,
    });
    expect(result.groups).toEqual([
      { key: "quoted", label: "Quoted", value: 2, previous: 0 },
      { key: "new", label: "New", value: 1, previous: 1 },
    ]);
  });

  it("names related documents by their title and folds keys the viewer cannot read into Other", async () => {
    const req = fakeReq({
      collections: {
        leads: {
          fields: [{ name: "download", type: "relationship", relationTo: "downloads" }],
          docs: [
            { id: 1, download: 10 },
            { id: 2, download: 10 },
            { id: 3, download: 11 },
            { id: 4, download: 12 },
            { id: 5 },
          ],
        },
        downloads: { useAsTitle: "title", docs: [{ id: 10, title: "Catalogue" }] },
      },
    });
    const result = await aggregate(req, { collection: "leads", groupBy: "download" });
    expect(result.groups).toEqual([
      { key: "10", label: "Catalogue", value: 2 },
      { key: "__other", label: "adminKit:aggregateOther", value: 3 },
    ]);
    expect(callsOf(req).find((call) => call.args.collection === "downloads")?.args).toMatchObject({
      collection: "downloads",
      overrideAccess: false,
      where: { id: { in: ["10", "11", "12"] } },
      select: { title: true },
    });
  });

  it("folds every related key into Other when the related collection is unreadable", async () => {
    const req = fakeReq({
      collections: {
        leads: {
          fields: [{ name: "download", type: "relationship", relationTo: "downloads" }],
          docs: [{ id: 1, download: 10 }],
        },
        downloads: { forbidden: true },
      },
    });
    const result = await aggregate(req, { collection: "leads", groupBy: "download" });
    expect(result.groups).toEqual([{ key: "__other", label: "adminKit:aggregateOther", value: 1 }]);
  });

  it("fails when the related titles cannot be read for any reason but access", async () => {
    const req = fakeReq({
      collections: {
        leads: {
          fields: [{ name: "download", type: "relationship", relationTo: "downloads" }],
          docs: [{ id: 1, download: 10 }],
        },
        downloads: { failing: true },
      },
    });
    await expect(aggregate(req, { collection: "leads", groupBy: "download" })).rejects.toThrow(
      "Connection lost"
    );
  });

  it("puts each bucket's groups on the bucket for stacked charts", async () => {
    const req = fakeReq({
      collections: {
        quotes: {
          docs: [
            { id: 1, createdAt: at("2026-12-01"), kind: "x" },
            { id: 2, createdAt: at("2026-12-01"), kind: "y" },
            { id: 3, createdAt: at("2026-12-02"), kind: "x" },
          ],
        },
      },
    });
    const result = await aggregate(req, {
      collection: "quotes",
      date: "createdAt",
      range: range(7),
      bucket: "day",
      groupBy: "kind",
    });
    expect(result.buckets?.[5]).toEqual({ start: "2026-12-01", value: 2, groups: { x: 1, y: 1 } });
    expect(result.buckets?.[6]).toEqual({ start: "2026-12-02", value: 1, groups: { x: 1 } });
  });

  it("reads drafts on a drafts collection unless the widget says otherwise", async () => {
    const req = fakeReq({ collections: { pages: { drafts: true }, tags: {} } });
    await aggregate(req, { collection: "pages", groupBy: "kind" });
    await aggregate(req, { collection: "pages", groupBy: "kind", draft: false });
    await aggregate(req, { collection: "tags", groupBy: "kind" });
    const reads = callsOf(req).filter((call) => call.args.pagination === false);
    expect(reads.map((call) => call.args.draft)).toEqual([true, false, false]);
  });

  it("applies the collection's base list filter with the widget's where", async () => {
    const req = fakeReq({
      collections: { quotes: { baseFilter: () => ({ archived: { equals: false } }) } },
    });
    await aggregate(req, { collection: "quotes", where: { status: { equals: "new" } } });
    expect(callsOf(req)[0]?.args.where).toEqual({
      and: [{ status: { equals: "new" } }, { archived: { equals: false } }],
    });
  });

  describe("over the row cap", () => {
    const many = (length: number) =>
      Array.from({ length }, (_, index) => ({
        id: index,
        createdAt: at("2026-12-01"),
        status: "new",
      }));
    const statusField = {
      name: "status",
      type: "select",
      options: [
        { label: "New", value: "new" },
        { label: "Quoted", value: "quoted" },
      ],
    };

    it("never reads rows once the count is over the cap", async () => {
      const req = fakeReq({
        collections: { quotes: { docs: many(4), fields: [statusField] } },
        count: () => 4,
      });
      await aggregate(req, {
        collection: "quotes",
        date: "createdAt",
        range: range(7),
        bucket: "day",
        maxRows: 3,
      });
      await aggregate(req, { collection: "quotes", groupBy: "status", maxRows: 3 });
      expect(callsOf(req).filter((call) => call.op === "find")).toEqual([]);
    });

    it("counts each bucket as the viewer instead", async () => {
      const req = fakeReq({ collections: { quotes: { docs: many(4) } }, count: () => 5 });
      const result = await aggregate(req, {
        collection: "quotes",
        date: "createdAt",
        range: range(7),
        bucket: "day",
        compare: true,
        maxRows: 3,
      });
      expect(result.mode).toBe("counts");
      expect(result.buckets).toHaveLength(7);
      expect(result.buckets?.[0]).toEqual({ start: "2026-11-26", value: 5, previous: 5 });
      expect(result.total).toBe(35);
      const counts = callsOf(req).filter((call) => call.op === "count");
      expect(counts).toHaveLength(15);
      expect(counts.every((call) => call.args.overrideAccess === false)).toBe(true);
      expect(counts[1]?.args.where).toEqual({
        createdAt: {
          greater_than_equal: "2026-11-26T00:00:00.000Z",
          less_than: "2026-11-27T00:00:00.000Z",
        },
      });
    });

    it("counts each select option for a grouped count", async () => {
      const req = fakeReq({
        collections: { quotes: { docs: many(4), fields: [statusField] } },
        count: (args) => {
          const where = String(JSON.stringify(args.where));
          if (missing(args)) {
            return 0;
          }
          return where.includes('"new"') ? 3 : where.includes('"quoted"') ? 1 : 4;
        },
      });
      const result = await aggregate(req, { collection: "quotes", groupBy: "status", maxRows: 3 });
      expect(result.groups).toEqual([
        { key: "new", label: "New", value: 3 },
        { key: "quoted", label: "Quoted", value: 1 },
      ]);
      expect(callsOf(req).filter((call) => call.op === "count")).toHaveLength(5);
    });

    it("asks for distinct values when the field has no options, up to 25", async () => {
      const req = fakeReq({
        collections: { quotes: { docs: many(4) } },
        distinct: ["DE", "FR"],
        count: (args) => (missing(args) ? 0 : 2),
      });
      const result = await aggregate(req, { collection: "quotes", groupBy: "country", maxRows: 3 });
      expect(result.groups?.map((group) => group.key)).toEqual(["DE", "FR"]);
      expect(callsOf(req).find((call) => call.op === "findDistinct")?.args).toMatchObject({
        field: "country",
        overrideAccess: false,
        limit: 26,
      });
      const tooMany = fakeReq({
        collections: { quotes: { docs: many(4) } },
        distinct: Array.from({ length: 26 }, (_, index) => `c${index}`),
      });
      await expect(
        aggregate(tooMany, { collection: "quotes", groupBy: "country", maxRows: 3 })
      ).rejects.toBeInstanceOf(AggregateLimitError);
    });

    it("counts documents with no value under Other, never as a null group", async () => {
      const req = fakeReq({
        collections: { quotes: { docs: many(4) } },
        distinct: ["DE", null],
        count: (args) => {
          const where = String(JSON.stringify(args.where));
          return missing(args) ? 2 : where.includes('"DE"') ? 1 : 5;
        },
      });
      const result = await aggregate(req, { collection: "quotes", groupBy: "country", maxRows: 3 });
      expect(result.groups).toEqual([
        { key: "DE", label: "DE", value: 1 },
        { key: "__other", label: "adminKit:aggregateOther", value: 2 },
      ]);
      expect(
        callsOf(req).find((call) => call.op === "count" && missing(call.args))?.args.where
      ).toEqual({ country: { exists: false } });
    });

    it("leaves Other out of a select count when every document has a value", async () => {
      const req = fakeReq({
        collections: { quotes: { docs: many(4), fields: [statusField] } },
        count: (args) => {
          const where = String(JSON.stringify(args.where));
          return missing(args) || where.includes('"quoted"') ? 0 : 4;
        },
      });
      const result = await aggregate(req, {
        collection: "quotes",
        date: "createdAt",
        range: range(7),
        groupBy: "status",
        compare: true,
        maxRows: 3,
      });
      expect(result.groups?.map((group) => group.key)).toEqual(["new", "quoted"]);
    });

    it("throws AggregateLimitError for a sum, a row count or groups by bucket", async () => {
      const req = fakeReq({ collections: { quotes: { docs: many(4), fields: [statusField] } } });
      const base = { collection: "quotes", maxRows: 3 };
      await expect(aggregate(req, { ...base, sum: "total" })).rejects.toBeInstanceOf(
        AggregateLimitError
      );
      await expect(
        aggregate(req, { ...base, groupBy: "status", countBy: "row" })
      ).rejects.toBeInstanceOf(AggregateLimitError);
      await expect(
        aggregate(req, {
          ...base,
          groupBy: "status",
          date: "createdAt",
          range: range(7),
          bucket: "day",
        })
      ).rejects.toBeInstanceOf(AggregateLimitError);
    });
  });
});
