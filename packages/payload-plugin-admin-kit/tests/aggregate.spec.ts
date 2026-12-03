import type { PayloadRequest } from "payload";
import { describe, expect, it } from "vitest";

import { AggregateLimitError, aggregateList, bucketFor, readRange } from "../src/data.js";
import type { AggregateArgs, Range } from "../src/types.js";
import { configReq, type Doc, forbidden, memoryLists } from "./viewer-list-memory.js";

type Collections = NonNullable<Parameters<typeof configReq>[0]>["collections"];

const now = new Date("2026-12-02T15:30:00Z");

const rangeReq = (query: Record<string, unknown> = {}, custom: Record<string, unknown> = {}) =>
  ({ query, payload: { config: { custom } } }) as unknown as PayloadRequest;

const range = (days: number): Range => readRange(rangeReq({ range: String(days) }), undefined, now);

const at = (iso: string) => `${iso}T10:00:00.000Z`;

const run = async (
  rows: Record<string, Doc[]>,
  args: AggregateArgs,
  {
    collections = {},
    fail,
  }: { collections?: Collections; fail?: Record<string, () => unknown> } = {}
) => {
  const lists = memoryLists(rows, { fail });
  const req = configReq({ collections, rows });
  const list = lists.open({
    collection: args.collection,
    where: args.where,
    draft: args.draft,
    window:
      args.range && args.date
        ? { field: args.date, from: args.range.from, to: args.range.to }
        : undefined,
  });
  return { result: await aggregateList(req, list, args), asked: lists.asked, req };
};

const missing = (where: unknown) => String(JSON.stringify(where)).includes('"exists":false');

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
    expect(readRange(rangeReq({ range: "abc" }), undefined, now).days).toBe(30);
    expect(readRange(rangeReq(), undefined, now).days).toBe(30);
    expect(
      readRange(rangeReq({ range: "14" }), { ranges: [14, 28], defaultRange: 28 }, now).days
    ).toBe(14);
    expect(
      readRange(rangeReq({ range: "30" }), { ranges: [14, 28], defaultRange: 28 }, now).days
    ).toBe(28);
  });

  it("reads the ranges from the plugin options when none are passed", () => {
    const req = rangeReq(
      { range: "60" },
      { adminKit: { dashboard: { ranges: [60], defaultRange: 60 } } }
    );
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

const leadsWith = (downloads: Partial<NonNullable<Collections>[string]> = {}) => ({
  collections: {
    leads: {
      fields: [{ name: "download", type: "relationship", relationTo: "downloads" }] as never,
    },
    downloads: { useAsTitle: "title", ...downloads },
  },
});

describe("aggregate over a viewer list", () => {
  it("counts the read span, then reads it once, capped, selecting only the fields it needs", async () => {
    const { asked } = await run(
      { quotes: [] },
      {
        collection: "quotes",
        date: "createdAt",
        range: range(7),
        compare: true,
        groupBy: "items.product",
        sum: "items.quantity",
      }
    );
    expect(asked.map(({ op }) => op)).toEqual(["count", "capped"]);
    expect(asked[0]?.args.window).toEqual({
      field: "createdAt",
      from: new Date("2026-11-19T00:00:00Z"),
      to: new Date("2026-12-03T00:00:00Z"),
    });
    expect(asked[1]).toMatchObject({
      args: asked[0]?.args,
      read: {
        maxRows: 10_000,
        select: { createdAt: true, items: { product: true, quantity: true } },
      },
    });
  });

  it("counts a plain total without reading rows", async () => {
    const quotes = Array.from({ length: 3 }, (_, id) => ({ id, createdAt: at("2026-12-01") }));
    const { result, asked } = await run(
      { quotes },
      { collection: "quotes", date: "createdAt", range: range(7), compare: true }
    );
    expect(result).toMatchObject({ total: 3, previousTotal: 0 });
    expect(asked.map(({ op }) => op)).toEqual(["count", "count"]);
  });

  it("counts by day with the previous window aligned bucket by bucket", async () => {
    const quotes = [
      { id: 1, createdAt: at("2026-11-26") },
      { id: 2, createdAt: at("2026-11-26") },
      { id: 3, createdAt: at("2026-12-02") },
      { id: 4, createdAt: at("2026-11-19") },
      { id: 5, createdAt: at("2026-11-25") },
    ];
    const { result } = await run(
      { quotes },
      { collection: "quotes", date: "createdAt", range: range(7), bucket: "day", compare: true }
    );
    expect(result.mode).toBe("rows");
    expect(result.total).toBe(3);
    expect(result.previousTotal).toBe(2);
    expect(result.buckets).toHaveLength(7);
    expect(result.buckets?.[0]).toEqual({ start: "2026-11-26", value: 2, previous: 1 });
    expect(result.buckets?.[6]).toEqual({ start: "2026-12-02", value: 1, previous: 1 });
    expect(result.buckets?.[3]).toEqual({ start: "2026-11-29", value: 0, previous: 0 });
  });

  it("bins 90 days into weeks with a short last week", async () => {
    const quotes = [
      { id: 1, createdAt: at("2026-09-04") },
      { id: 2, createdAt: at("2026-12-02") },
    ];
    const { result } = await run(
      { quotes },
      { collection: "quotes", date: "createdAt", range: range(90), bucket: "week" }
    );
    expect(result.buckets).toHaveLength(13);
    expect(result.buckets?.[0]).toEqual({ start: "2026-09-04", value: 1 });
    expect(result.buckets?.[12]).toEqual({ start: "2026-11-27", value: 1 });
  });

  it("flattens array paths and counts a request once per product unless counting rows", async () => {
    const quotes = [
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
    const args = {
      collection: "quotes",
      date: "createdAt",
      range: range(7),
      groupBy: "items.product",
    };
    const { result: byDocument } = await run({ quotes }, args);
    expect(byDocument.groups).toEqual([
      { key: "a", label: "a", value: 2 },
      { key: "b", label: "b", value: 1 },
    ]);
    const { result: byRow } = await run({ quotes }, { ...args, countBy: "row" });
    expect(byRow.groups?.map((group) => group.value)).toEqual([3, 1]);
    const { result: units } = await run({ quotes }, { ...args, sum: "items.quantity" });
    expect(units.groups?.map((group) => [group.key, group.value])).toEqual([
      ["a", 7],
      ["b", 5],
    ]);
    expect(units.total).toBe(12);
  });

  const statusField = {
    name: "status",
    type: "select",
    options: [
      { label: "New", value: "new" },
      { label: { en: "Quoted" }, value: "quoted" },
    ],
  };

  it("labels select groups with their option labels and keeps per-group previous values", async () => {
    const quotes = [
      { id: 1, createdAt: at("2026-12-01"), status: "new" },
      { id: 2, createdAt: at("2026-12-01"), status: "quoted" },
      { id: 3, createdAt: at("2026-12-01"), status: "quoted" },
      { id: 4, createdAt: at("2026-11-20"), status: "new" },
    ];
    const { result } = await run(
      { quotes },
      {
        collection: "quotes",
        date: "createdAt",
        range: range(7),
        groupBy: "status",
        compare: true,
      },
      { collections: { quotes: { fields: [statusField] as never } } }
    );
    expect(result.groups).toEqual([
      { key: "quoted", label: "Quoted", value: 2, previous: 0 },
      { key: "new", label: "New", value: 1, previous: 1 },
    ]);
  });

  it("names related documents by their title and folds keys the viewer cannot read into Other", async () => {
    const leads = [
      { id: 1, download: 10 },
      { id: 2, download: 10 },
      { id: 3, download: 11 },
      { id: 4, download: 12 },
      { id: 5 },
    ];
    const { result, req } = await run(
      { leads, downloads: [{ id: 10, title: "Catalogue" }] },
      { collection: "leads", groupBy: "download" },
      leadsWith()
    );
    expect(result.groups).toEqual([{ key: "10", label: "Catalogue", value: 2 }]);
    expect(result.other).toEqual({ label: "adminKit:aggregateOther", value: 3 });
    expect(req.payload.find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "downloads",
        overrideAccess: false,
        where: { id: { in: ["10", "11", "12"] } },
        select: { title: true },
      })
    );
  });

  it("folds every related key into Other when the related collection is unreadable", async () => {
    const { req } = await run({ leads: [] }, { collection: "leads" }, leadsWith());
    req.payload.find.mockRejectedValueOnce(forbidden());
    const lists = memoryLists({ leads: [{ id: 1, download: 10 }] });
    const result = await aggregateList(req, lists.open({ collection: "leads" }), {
      collection: "leads",
      groupBy: "download",
    });
    expect(result.groups).toEqual([]);
    expect(result.other).toEqual({ label: "adminKit:aggregateOther", value: 1 });
  });

  it("fails when the related titles cannot be read for any reason but access", async () => {
    const { req } = await run({ leads: [] }, { collection: "leads" }, leadsWith());
    req.payload.find.mockRejectedValueOnce(new Error("Connection lost"));
    const lists = memoryLists({ leads: [{ id: 1, download: 10 }] });
    await expect(
      aggregateList(req, lists.open({ collection: "leads" }), {
        collection: "leads",
        groupBy: "download",
      })
    ).rejects.toThrow("Connection lost");
  });

  it("puts each bucket's groups on the bucket for stacked charts", async () => {
    const quotes = [
      { id: 1, createdAt: at("2026-12-01"), kind: "x" },
      { id: 2, createdAt: at("2026-12-01"), kind: "y" },
      { id: 3, createdAt: at("2026-12-02"), kind: "x" },
    ];
    const { result } = await run(
      { quotes },
      { collection: "quotes", date: "createdAt", range: range(7), bucket: "day", groupBy: "kind" }
    );
    expect(result.buckets?.[5]).toEqual({ start: "2026-12-01", value: 2, groups: { x: 1, y: 1 } });
    expect(result.buckets?.[6]).toEqual({ start: "2026-12-02", value: 1, groups: { x: 1 } });
  });

  it("keeps Other out of the groups and on its own field, in the result and in each bucket", async () => {
    const quotes = [
      { id: 1, createdAt: at("2026-12-01"), kind: "x" },
      { id: 2, createdAt: at("2026-12-01") },
      { id: 3, createdAt: at("2026-11-20") },
    ];
    const { result } = await run(
      { quotes },
      {
        collection: "quotes",
        date: "createdAt",
        range: range(7),
        bucket: "day",
        groupBy: "kind",
        compare: true,
      }
    );
    expect(result.groups).toEqual([{ key: "x", label: "x", value: 1, previous: 0 }]);
    expect(result.other).toEqual({ label: "adminKit:aggregateOther", value: 1, previous: 1 });
    expect(result.buckets?.[5]).toEqual({
      start: "2026-12-01",
      value: 2,
      previous: 0,
      groups: { x: 1 },
      other: 1,
    });
  });

  describe("over the row cap", () => {
    const many = (length: number, extra: (index: number) => Doc = () => ({ status: "new" })) =>
      Array.from({ length }, (_, index) => ({
        id: index,
        createdAt: at("2026-12-01"),
        ...extra(index),
      }));
    const selects = { collections: { quotes: { fields: [statusField] as never } } };

    it("never reads rows once the count is over the cap", async () => {
      const quotes = many(4);
      const dated = await run(
        { quotes },
        { collection: "quotes", date: "createdAt", range: range(7), bucket: "day", maxRows: 3 },
        selects
      );
      const grouped = await run(
        { quotes },
        { collection: "quotes", groupBy: "status", maxRows: 3 },
        selects
      );
      for (const { asked } of [dated, grouped]) {
        expect(asked.filter(({ op }) => op !== "count")).toEqual([]);
      }
    });

    it("counts each bucket instead", async () => {
      const { result, asked } = await run(
        { quotes: many(5) },
        {
          collection: "quotes",
          date: "createdAt",
          range: range(7),
          bucket: "day",
          compare: true,
          maxRows: 3,
        }
      );
      expect(result.mode).toBe("counts");
      expect(result.buckets).toHaveLength(7);
      expect(result.buckets?.[5]).toEqual({ start: "2026-12-01", value: 5, previous: 0 });
      expect(result.total).toBe(5);
      expect(asked).toHaveLength(15);
      expect(asked[1]?.args.window).toEqual({
        field: "createdAt",
        from: new Date("2026-11-26T00:00:00Z"),
        to: new Date("2026-11-27T00:00:00Z"),
      });
    });

    it("counts each select option for a grouped count", async () => {
      const quotes = many(4, (index) => ({ status: index < 3 ? "new" : "quoted" }));
      const { result, asked } = await run(
        { quotes },
        { collection: "quotes", groupBy: "status", maxRows: 3 },
        selects
      );
      expect(result.groups).toEqual([
        { key: "new", label: "New", value: 3 },
        { key: "quoted", label: "Quoted", value: 1 },
      ]);
      expect(asked.filter(({ op }) => op === "count")).toHaveLength(5);
    });

    it("asks for distinct values when the field has no options, up to 25", async () => {
      const quotes = many(4, (index) => ({ country: index % 2 ? "DE" : "FR" }));
      const { result, asked } = await run(
        { quotes },
        { collection: "quotes", groupBy: "country", maxRows: 3 }
      );
      expect(result.groups?.map((group) => group.key).sort()).toEqual(["DE", "FR"]);
      expect(asked.find(({ op }) => op === "distinct")?.read).toEqual({
        field: "country",
        limit: 26,
      });
      const tooMany = many(30, (index) => ({ country: `c${index}` }));
      await expect(
        run({ quotes: tooMany }, { collection: "quotes", groupBy: "country", maxRows: 3 })
      ).rejects.toBeInstanceOf(AggregateLimitError);
    });

    it("counts documents with no value under Other, never as a null group", async () => {
      const quotes = many(4, (index) =>
        index === 0 ? { country: "DE" } : index === 1 ? { country: null } : {}
      );
      const { result, asked } = await run(
        { quotes },
        { collection: "quotes", groupBy: "country", maxRows: 3 }
      );
      expect(result.groups).toEqual([{ key: "DE", label: "DE", value: 1 }]);
      expect(result.other).toEqual({ label: "adminKit:aggregateOther", value: 3 });
      expect(asked.find(({ args }) => missing(args.where))?.args.where).toEqual({
        country: { exists: false },
      });
    });

    it("leaves Other out of a select count when every document has a value", async () => {
      const { result } = await run(
        { quotes: many(4) },
        {
          collection: "quotes",
          date: "createdAt",
          range: range(7),
          groupBy: "status",
          compare: true,
          maxRows: 3,
        },
        selects
      );
      expect(result.groups?.map((group) => group.key)).toEqual(["new", "quoted"]);
      expect(result.other).toBeUndefined();
    });

    it("throws AggregateLimitError for a sum, a row count or groups by bucket", async () => {
      const base = { collection: "quotes", maxRows: 3 };
      const rows = { quotes: many(4) };
      await expect(run(rows, { ...base, sum: "total" }, selects)).rejects.toBeInstanceOf(
        AggregateLimitError
      );
      await expect(
        run(rows, { ...base, groupBy: "status", countBy: "row" }, selects)
      ).rejects.toBeInstanceOf(AggregateLimitError);
      await expect(
        run(
          rows,
          { ...base, groupBy: "status", date: "createdAt", range: range(7), bucket: "day" },
          selects
        )
      ).rejects.toBeInstanceOf(AggregateLimitError);
    });
  });
});
