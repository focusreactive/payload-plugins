import { describe, expect, it, vi } from "vitest";

import { heatmap, timeSeries } from "../../src/dashboard/factories.js";
import { daysBefore, fakeReq, range, readable } from "../dashboard-fakes.js";

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));

const { loadSeries } = await import("../../src/dashboard/kinds/series.js");
const { loadHeatmap } = await import("../../src/dashboard/kinds/heatmap.js");

const context = (docs: unknown[], days = 30) => ({
  req: fakeReq({ collections: { quoteRequests: {} }, find: () => ({ docs }) }),
  permissions: readable("quoteRequests"),
  range: range(days),
  options: {},
  key: "requests",
});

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
    expect(model).toMatchObject({
      bucket: "day",
      total: 2,
      previousTotal: 1,
      href: "/admin/collections/quoteRequests",
    });
    expect(model.points).toHaveLength(30);
    expect(model.points.at(-1)).toEqual({ start: "2026-12-02", current: 2, previous: 1 });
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

  it("uses the project's load", async () => {
    const model = { bucket: "day" as const, points: [], total: 4 };
    const result = await loadSeries(
      context([]),
      timeSeries({ label: "Units", load: async () => model })
    );
    expect(result).toEqual({ state: "ready", model });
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

  it("reads only the window, with the date selected", async () => {
    const ctx = context([]);
    await loadHeatmap(ctx, { ...when, bins: 4 });
    expect(ctx.req.payload.find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "quoteRequests",
        select: { createdAt: true },
        where: {
          createdAt: {
            greater_than_equal: "2026-11-03T00:00:00.000Z",
            less_than: "2026-12-03T00:00:00.000Z",
          },
        },
        overrideAccess: false,
      })
    );
    expect(await loadHeatmap(ctx, when)).toEqual({ state: "empty" });
  });
});
