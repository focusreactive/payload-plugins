import { describe, expect, it, vi } from "vitest";

import { metric, metrics } from "../../src/dashboard/factories";
import type { AdminKitOptions } from "../../src/types";
import { daysBefore, type Doc, forbidden, memoryContext, memoryHref } from "../viewer-list-memory";

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));

const { loadMetric, loadMetrics } = await import("../../src/dashboard/kinds/metric");

const rows = [
  { id: 1, createdAt: daysBefore(1) },
  { id: 2, createdAt: daysBefore(10) },
  { id: 3, createdAt: daysBefore(29) },
  { id: 4, createdAt: daysBefore(31) },
  { id: 5, createdAt: daysBefore(55) },
];

const quotes = metric({
  label: "Quote requests",
  collection: "quoteRequests",
  date: "createdAt",
  compare: "previous-period",
});

const window = {
  field: "createdAt",
  from: "2026-11-03T00:00:00.000Z",
  to: "2026-12-03T00:00:00.000Z",
};

const context = (
  docs: Doc[] = rows,
  options: AdminKitOptions = {},
  extra: Partial<Parameters<typeof memoryContext>[0]> = {}
) =>
  memoryContext({
    rows: { quoteRequests: docs },
    collections: { quoteRequests: { label: "Quote request" } },
    options,
    key: "quotes",
    ...extra,
  });

describe("metric", () => {
  it("counts the window and the one before it, read as the viewer", async () => {
    const ctx = context();
    expect(await loadMetric(ctx, quotes)).toEqual({
      state: "ready",
      model: { value: 3, previous: 2 },
    });
    expect(ctx.asked.map(({ op }) => op)).toEqual(["count", "count"]);
    expect(ctx.asked.map(({ args }) => args.window?.from.toISOString())).toEqual([
      window.from,
      "2026-10-04T00:00:00.000Z",
    ]);
  });

  it("gives no previous value without compare and a spark per bucket when asked", async () => {
    const ctx = context();
    const result = await loadMetric(ctx, { ...quotes, compare: undefined, spark: true });
    expect(result).toMatchObject({ state: "ready", model: { value: 3 } });
    const model = (result as { model: { previous?: number; spark?: number[] } }).model;
    expect(model.previous).toBeUndefined();
    expect(model.spark).toHaveLength(30);
    expect(model.spark?.reduce((sum, value) => sum + value, 0)).toBe(3);
  });

  it("counts every matching document when the metric has no date", async () => {
    const ctx = context();
    const result = await loadMetric(ctx, metric({ label: "New", collection: "quoteRequests" }));
    expect(result).toMatchObject({ state: "ready", model: { value: 5 } });
  });

  it("uses the project's load instead of the kit query", async () => {
    const ctx = context();
    const load = vi.fn(async () => ({ value: 12, previous: 9 }));
    const result = await loadMetric(ctx, metric({ label: "Machines", load }));
    expect(result).toEqual({ state: "ready", model: { value: 12, previous: 9 } });
    expect(load).toHaveBeenCalledWith({ req: ctx.req, range: ctx.range });
    expect(ctx.asked).toEqual([]);
  });

  it("shows the empty state when the project's load returns nothing, and 0 as a value", async () => {
    const none = metric({ label: "Machines", load: async () => undefined });
    expect(await loadMetric(context(), none)).toEqual({ state: "empty" });
    const zero = metric({ label: "Machines", load: async () => ({ value: 0 }) });
    expect(await loadMetric(context(), zero)).toEqual({ state: "ready", model: { value: 0 } });
  });

  it("asks for the drafts the spec names", async () => {
    const ctx = context();
    await loadMetric(ctx, { ...quotes, draft: false });
    expect(ctx.asked.every(({ args }) => args.draft === false)).toBe(true);
  });

  it("links the list it counts, window included, or an href", async () => {
    const where = { status: { equals: "new" } };
    const list = await loadMetric(context(), { ...quotes, where, link: "list" });
    const href = (list as { model: { href?: string } }).model.href;
    expect(memoryHref(href)).toEqual({
      path: "memory:quoteRequests",
      collection: "quoteRequests",
      where,
      window,
    });
    const own = await loadMetric(context(), { ...quotes, link: { href: "/admin/somewhere" } });
    expect(own).toMatchObject({ model: { href: "/admin/somewhere" } });
  });

  it("links a shared preset by its title, narrowed to the dashboard window", async () => {
    const shared = { id: 9, title: "New", relatedCollection: "quoteRequests", isShared: true };
    const ctx = context(
      rows,
      {},
      { rows: { quoteRequests: rows, "payload-query-presets": [shared] } }
    );
    const result = await loadMetric(ctx, { ...quotes, link: { preset: "New" } });
    expect(result.state === "ready" && memoryHref(result.model.href)).toEqual({
      path: "memory:quoteRequests",
      collection: "quoteRequests",
      savedView: { id: 9 },
      window,
    });
  });

  it("keeps the widget's where on a preset link, so the list holds the rows it counts", async () => {
    const shared = { id: 9, title: "New", relatedCollection: "quoteRequests", isShared: true };
    const where = { status: { equals: "new" } };
    const ctx = context(
      rows,
      {},
      { rows: { quoteRequests: rows, "payload-query-presets": [shared] } }
    );
    const dated = await loadMetric(ctx, { ...quotes, where, link: { preset: "New" } });
    expect(dated.state === "ready" && memoryHref(dated.model.href)).toEqual({
      path: "memory:quoteRequests",
      collection: "quoteRequests",
      savedView: { id: 9 },
      where,
      window,
    });
    const undated = await loadMetric(ctx, {
      ...quotes,
      date: undefined,
      where,
      link: { preset: "New" },
    });
    expect(undated.state === "ready" && memoryHref(undated.model.href)).toEqual({
      path: "memory:quoteRequests",
      collection: "quoteRequests",
      savedView: { id: 9 },
      where,
    });
  });

  it("falls back to the list link when no shared preset has the title", async () => {
    const result = await loadMetric(context(), { ...quotes, link: { preset: "Gone" } });
    expect(result.state === "ready" && memoryHref(result.model.href)).toEqual({
      path: "memory:quoteRequests",
      collection: "quoteRequests",
      window,
    });
  });

  it("shows no access when the read is refused", async () => {
    const ctx = context(rows, {}, { fail: { quoteRequests: forbidden } });
    expect(await loadMetric(ctx, quotes)).toEqual({
      state: "no-access",
      label: "Quote requests",
    });
  });

  it("links the limit error to the rows the sum would have read, whatever the widget links to", async () => {
    const many = Array.from({ length: 10_001 }, (_, id) => ({
      id,
      createdAt: daysBefore(1),
      status: "new",
    }));
    const ctx = context(many);
    const where = { status: { equals: "new" } };
    const revenue = metric({
      ...quotes,
      label: "Revenue",
      sum: "total",
      where,
      link: { href: "/admin/reports" },
    });
    const result = await loadMetric(ctx, revenue);
    expect(result).toMatchObject({ state: "error", message: "adminKit:widgetTooMany" });
    expect(memoryHref((result as { href?: string }).href)).toEqual({
      path: "memory:quoteRequests",
      collection: "quoteRequests",
      where,
      window,
    });
  });

  it("logs any other failure and shows the error state", async () => {
    const ctx = context(
      rows,
      {},
      {
        fail: {
          quoteRequests: () => new Error("db down"),
        },
      }
    );
    expect(await loadMetric(ctx, quotes)).toEqual({ state: "error" });
    expect(ctx.req.payload.logger.error).toHaveBeenCalled();
  });
});

describe("metrics band", () => {
  const options: AdminKitOptions = {
    dashboard: {
      widgets: {
        quotes,
        leads: metric({ label: "Leads", collection: "resourceLeads", date: "createdAt" }),
        team: metric({ label: "Team", collection: "quoteRequests", roles: ["admin"] }),
        create: { kind: "quickActions", label: "Create" },
      },
      layouts: { default: [] },
    },
  };

  it("loads each listed metric and leaves out unknown keys, other kinds, unreadable ones and other roles", async () => {
    const ctx = context(rows, options);
    const result = await loadMetrics(
      ctx,
      metrics({ label: "Band", items: ["quotes", "leads", "team", "create", "nope"] })
    );
    expect(result).toEqual({
      state: "ready",
      model: {
        items: [
          {
            key: "quotes",
            label: "Quote requests",
            result: { state: "ready", model: { value: 3, previous: 2 } },
          },
        ],
      },
    });
  });

  it("cuts off a metric that never answers, and shows the others", async () => {
    vi.useFakeTimers();
    const hanging = metric({ label: "Hanging", load: () => new Promise<never>(() => undefined) });
    const ctx = context(rows, {
      dashboard: { widgets: { quotes, hanging }, layouts: { default: [] } },
    });
    const band = loadMetrics(ctx, metrics({ label: "Band", items: ["quotes", "hanging"] }));
    await vi.advanceTimersByTimeAsync(60_000);

    expect(await band).toMatchObject({
      model: { items: [{ result: { state: "ready" } }, { result: { state: "error" } }] },
    });
    expect(ctx.req.payload.logger.error).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ msg: 'admin-kit: the "hanging" widget failed' })
    );
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });
});
