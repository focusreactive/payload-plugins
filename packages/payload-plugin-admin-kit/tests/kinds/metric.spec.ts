import type { Where } from "payload";
import { describe, expect, it, vi } from "vitest";

import { metric, metrics } from "../../src/dashboard/factories.js";
import type { AdminKitOptions } from "../../src/types.js";
import { daysBefore, fakeReq, forbidden, range, readable } from "../dashboard-fakes.js";

type Row = Record<string, unknown>;
type Read = (args: { collection?: string }) => Row[];

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));

const { loadMetric, loadMetrics } = await import("../../src/dashboard/kinds/metric.js");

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

const matches = (row: Row, where: Where | undefined): boolean =>
  Object.entries(where ?? {}).every(([field, condition]) => {
    if (field === "and") {
      return (condition as Where[]).every((part) => matches(row, part));
    }
    return Object.entries(condition as Record<string, string>).every(([operator, value]) => {
      if (operator === "greater_than_equal") {
        return String(row[field]) >= value;
      }
      if (operator === "less_than") {
        return String(row[field]) < value;
      }
      throw new Error(`fake count: unsupported operator ${operator}`);
    });
  });

const context = (read: Read = () => rows, options: AdminKitOptions = {}) => ({
  req: fakeReq({
    collections: { quoteRequests: { label: "Quote request" } },
    find: (args) => ({ docs: read(args) }),
    count: (args) => read(args).filter((row) => matches(row, args.where as Where)).length,
    options,
  }),
  permissions: readable("quoteRequests"),
  range: range(30),
  options,
  key: "quotes",
});

const counts = (req: ReturnType<typeof context>["req"]) =>
  req.payload.count.mock.calls.map(([args]) => args);

describe("metric", () => {
  it("counts the window and the one before it, read as the viewer", async () => {
    const ctx = context();
    expect(await loadMetric(ctx, quotes)).toEqual({
      state: "ready",
      model: { value: 3, previous: 2 },
    });
    expect(counts(ctx.req)).toHaveLength(2);
    expect(counts(ctx.req)[0]).toMatchObject({
      collection: "quoteRequests",
      overrideAccess: false,
      user: ctx.req.user,
    });
    expect(ctx.req.payload.find).not.toHaveBeenCalled();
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
    expect(ctx.req.payload.find).not.toHaveBeenCalled();
    expect(ctx.req.payload.count).not.toHaveBeenCalled();
  });

  it("links the list or an href", async () => {
    const list = await loadMetric(context(), { ...quotes, link: "list" });
    expect(list).toMatchObject({ model: { href: "/admin/collections/quoteRequests" } });
    const href = await loadMetric(context(), { ...quotes, link: { href: "/admin/somewhere" } });
    expect(href).toMatchObject({ model: { href: "/admin/somewhere" } });
  });

  it("links a shared preset by its title", async () => {
    const ctx = context(({ collection }) =>
      collection === "payload-query-presets" ? [{ id: 9 }] : rows
    );
    const result = await loadMetric(ctx, { ...quotes, link: { preset: "New" } });
    expect(result).toMatchObject({
      model: { href: "/admin/collections/quoteRequests?preset=9" },
    });
  });

  it("shows no access when the read is refused", async () => {
    const ctx = context(() => {
      throw forbidden();
    });
    expect(await loadMetric(ctx, quotes)).toEqual({
      state: "no-access",
      label: "Quote requests",
    });
  });

  it("shows the limit error with the list link when a sum has too many rows", async () => {
    const many = Array.from({ length: 10_001 }, (_, id) => ({ id, createdAt: daysBefore(1) }));
    const ctx = context(() => many);
    const revenue = metric({ ...quotes, label: "Revenue", sum: "total" });
    expect(await loadMetric(ctx, revenue)).toEqual({
      state: "error",
      message: "adminKit:widgetTooMany",
      href: "/admin/collections/quoteRequests",
    });
  });

  it("logs any other failure and shows the error state", async () => {
    const ctx = context(() => {
      throw new Error("db down");
    });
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
    const ctx = context(undefined, options);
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

  it("shows no access when no listed metric is readable", async () => {
    const ctx = { ...context(undefined, options), permissions: readable() };
    expect(await loadMetrics(ctx, metrics({ label: "Band", items: ["quotes"] }))).toEqual({
      state: "no-access",
      label: "Band",
    });
  });
});
