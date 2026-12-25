import { describe, expect, it, vi } from "vitest";

import { heatmap, timeSeries } from "../../src/dashboard/factories";
import { daysBefore, memoryContext, memoryHref } from "../viewer-list-memory";

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));

const { loadSeries } = await import("../../src/dashboard/kinds/series");
const { loadHeatmap } = await import("../../src/dashboard/kinds/heatmap");

const context = (docs: Record<string, unknown>[], days = 30) =>
  memoryContext({
    rows: { quoteRequests: docs },
    collections: { quoteRequests: {} },
    days,
    key: "requests",
  });

const window = {
  field: "createdAt",
  from: "2026-11-03T00:00:00.000Z",
  to: "2026-12-03T00:00:00.000Z",
};

const requests = timeSeries({
  label: "Requests over time",
  collection: "quoteRequests",
  date: "createdAt",
  compare: "previous-period",
});

describe("time series", () => {
  it("bins by day at 30 days with the previous window aligned", async () => {
    const result = await loadSeries(
      context([
        { id: 1, createdAt: daysBefore(0) },
        { id: 2, createdAt: daysBefore(0) },
        { id: 3, createdAt: daysBefore(30) },
      ]),
      requests
    );
    expect(result.state).toBe("ready");
    const { model } = result as Extract<typeof result, { state: "ready" }>;
    expect(model).toMatchObject({ bucket: "day", total: 2, previousTotal: 1 });
    expect(model.points).toHaveLength(30);
    expect(model.points.at(-1)).toEqual({ start: "2026-12-02", current: 2, previous: 1 });
  });

  it("links the list it counts, with the where and the window, when it names no link", async () => {
    const where = { status: { equals: "new" } };
    const result = await loadSeries(context([{ id: 1, createdAt: daysBefore(0), status: "new" }]), {
      ...requests,
      where,
    });
    const { model } = result as Extract<typeof result, { state: "ready" }>;
    expect(memoryHref(model.href)).toEqual({
      path: "memory:quoteRequests",
      collection: "quoteRequests",
      where,
      window,
    });
  });

  it("asks for the drafts the spec names, else the collection's own rule", async () => {
    const ctx = context([]);
    await loadSeries(ctx, { ...requests, draft: false });
    expect(ctx.asked.every(({ args }) => args.draft === false)).toBe(true);
    const plain = context([]);
    await loadSeries(plain, requests);
    expect(plain.asked.every(({ args }) => args.draft === undefined)).toBe(true);
  });

  it("bins by week at 90 days, or as the spec says", async () => {
    const docs = [{ id: 1, createdAt: daysBefore(3) }];
    const weekly = await loadSeries(context(docs, 90), requests);
    expect(weekly).toMatchObject({ state: "ready", model: { bucket: "week" } });
    const daily = await loadSeries(context(docs, 90), { ...requests, bucket: "day" });
    expect(daily).toMatchObject({ state: "ready", model: { bucket: "day" } });
  });

  it("is empty when neither window has a row", async () => {
    expect(await loadSeries(context([]), requests)).toEqual({ state: "empty" });
  });

  it("is empty when only the previous period has rows", async () => {
    const earlier = context([{ id: 1, createdAt: daysBefore(30) }]);
    expect(await loadSeries(earlier, requests)).toEqual({ state: "empty" });
    const loaded = timeSeries({
      label: "Loaded",
      load: async () => ({ bucket: "day", points: [], total: 0, previousTotal: 4 }),
    });
    expect(await loadSeries(context([]), loaded)).toEqual({ state: "empty" });
  });

  it("uses the project's load", async () => {
    const model = { bucket: "day" as const, points: [], total: 4 };
    const result = await loadSeries(
      context([]),
      timeSeries({ label: "Units", load: async () => model })
    );
    expect(result).toEqual({ state: "ready", model });
  });

  it("shows the empty state when the project's load finds nothing", async () => {
    const none = timeSeries({ label: "Units", load: async () => undefined });
    expect(await loadSeries(context([]), none)).toEqual({ state: "empty" });
    const zero = timeSeries({
      label: "Units",
      load: async () => ({ bucket: "day" as const, points: [], total: 0 }),
    });
    expect(await loadSeries(context([]), zero)).toEqual({ state: "empty" });
  });
});

describe("heatmap", () => {
  const when = heatmap({
    label: "When requests arrive",
    collection: "quoteRequests",
    date: "createdAt",
  });

  it("counts rows by UTC weekday and hour band", async () => {
    const result = await loadHeatmap(
      context([
        { id: 1, createdAt: "2026-11-30T09:15:00Z" },
        { id: 2, createdAt: "2026-11-30T10:45:00Z" },
        { id: 3, createdAt: "2026-12-01T23:59:00Z" },
      ]),
      when
    );
    expect(result.state).toBe("ready");
    const { model } = result as Extract<typeof result, { state: "ready" }>;
    expect(model.rows).toHaveLength(7);
    expect(model.columns).toHaveLength(6);
    expect(model.cells[0]?.[2]).toBe(2);
    expect(model.cells[1]?.[5]).toBe(1);
    expect(model.max).toBe(2);
  });

  it("reads only the window, with the date selected, capped at the row limit", async () => {
    const ctx = context([]);
    await loadHeatmap(ctx, { ...when, bins: 4 });
    expect(ctx.asked).toEqual([
      expect.objectContaining({
        op: "capped",
        read: { select: { createdAt: true }, maxRows: 10_000 },
      }),
    ]);
    expect(memoryHref(ctx.lists.open(ctx.asked[0]?.args ?? { collection: "" }).href)).toMatchObject(
      {
        collection: "quoteRequests",
        window,
      }
    );
    expect(await loadHeatmap(ctx, when)).toEqual({ state: "empty" });
  });

  it("shows the limit error past the row limit", async () => {
    const many = Array.from({ length: 10_001 }, (_, id) => ({ id, createdAt: daysBefore(1) }));
    const result = await loadHeatmap(context(many), when);
    expect(result).toMatchObject({ state: "error", message: "adminKit:widgetTooMany" });
    expect(memoryHref((result as { href?: string }).href)).toMatchObject({ window });
  });

  it("shows the empty state when the project's load finds nothing", async () => {
    const none = heatmap({ label: "When", load: async () => undefined });
    expect(await loadHeatmap(context([]), none)).toEqual({ state: "empty" });
    const zero = heatmap({
      label: "When",
      load: async () => ({ rows: [], columns: [], cells: [], max: 0 }),
    });
    expect(await loadHeatmap(context([]), zero)).toEqual({ state: "empty" });
  });
});
