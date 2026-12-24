import type { WidgetServerProps } from "payload";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import {
  custom,
  metric,
  metrics,
  queue,
  quickActions,
  recordList,
  timeSeries,
} from "../../src/dashboard/factories";
import type { AdminKitOptions } from "../../src/types";
import { configReq, memoryLists, readable } from "../viewer-list-memory";

const rendered = vi.hoisted(() => ({ props: undefined as unknown }));
const memory = vi.hoisted(() => ({ lists: undefined as unknown }));

vi.mock("../../src/viewer-list", async (original) => ({
  ...(await original<typeof import("../../src/viewer-list")>()),
  viewerList: (_req: unknown, args: Parameters<ReturnType<typeof memoryLists>["open"]>[0]) =>
    (memory.lists as ReturnType<typeof memoryLists>).open(args),
}));

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));
vi.mock("@payloadcms/ui/elements/RenderServerComponent", () => ({
  RenderServerComponent: (props: unknown) => {
    rendered.props = props;
    return "custom";
  },
}));

const { KitWidget } = await import("../../src/dashboard/KitWidget");
const views = await import("../../src/dashboard/views");
const { WidgetBoundary } = await import("../../src/ui/frame/WidgetBoundary");
const { WidgetFrame } = await import("../../src/ui/frame/WidgetFrame");

const options: AdminKitOptions = {
  dashboard: {
    widgets: {
      requests: timeSeries({
        label: "Requests over time",
        collection: "quoteRequests",
        date: "createdAt",
        compare: "previous-period",
        linkLabel: "All requests",
      }),
      team: metric({ label: "Team", collection: "users", roles: ["admin"] }),
      quotes: metric({ label: "Quote requests", collection: "quoteRequests" }),
      band: metrics({ label: "At a glance", items: ["quotes", "team"] }),
      create: quickActions({ label: "Quick create" }),
      chart: custom({ label: "Chart", Component: "./Chart#Chart" }),
      leads: recordList({
        label: "Latest leads",
        linkLabel: "View leads",
        collection: "quoteRequests",
        sort: "-createdAt",
        row: { title: "company", glyph: "person" },
      }),
      waiting: queue({ label: "New quote requests", queue: "new" }),
    },
    layouts: { default: [] },
  },
  sidebar: {
    sections: [
      {
        groups: [
          {
            label: "Sales",
            entries: [
              { collection: "quoteRequests", icon: "./icons#Quote" },
              { collection: "users" },
            ],
          },
        ],
      },
    ],
  },
};

const render = async (slug: string, permissions = readable("quoteRequests"), query = {}) => {
  const req = configReq({
    collections: { quoteRequests: { label: "Quote request" }, users: {} },
    options,
    query,
  });
  const lists = memoryLists({});
  memory.lists = lists;
  const element = await KitWidget({
    req,
    permissions,
    widgetSlug: slug,
    widgetData: {},
  } as unknown as WidgetServerProps);
  return {
    asked: lists.asked,
    element: element as { type: unknown; props: Record<string, unknown> },
  };
};

describe("KitWidget", () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-02T12:00:00Z"));
  });

  it("streams a time series into the feature card with the range from the URL", async () => {
    const { element, asked } = await render("admin-kit-requests", undefined, { range: "7" });
    expect(element.type).toBe(views.SeriesView);
    expect(element.props).toMatchObject({
      title: "Requests over time",
      tone: "feature",
      skeleton: "chart",
      compare: true,
      until: "2026-12-03",
      linkLabel: "All requests",
    });
    await expect(element.props.data).resolves.toEqual({ state: "empty" });
    expect(asked[0]?.args).toMatchObject({
      collection: "quoteRequests",
      window: { field: "createdAt", from: new Date("2026-11-19T00:00:00Z") },
    });
  });

  it("shows no access for a role the widget excludes, without reading", async () => {
    const { element, asked } = await render("admin-kit-team", readable("users"));
    expect(element.type).toBe(WidgetFrame);
    expect(element.props).toMatchObject({ state: "no-access", noAccess: "Team" });
    expect(asked).toEqual([]);
  });

  it("shows no access for a collection the viewer cannot read, without reading", async () => {
    const { element, asked } = await render("admin-kit-quotes", readable());
    expect(element.props).toMatchObject({ state: "no-access", noAccess: "Quote requests" });
    expect(asked).toEqual([]);
  });

  it("tells the browser nothing of a band's metric the viewer may not see", async () => {
    const { element } = await render("admin-kit-band");
    expect(element.props.tiles).toEqual([{ key: "quotes" }]);
  });

  it("shows no access for a band without a metric the viewer may see, without reading", async () => {
    const { element, asked } = await render("admin-kit-band", readable());
    expect(element.props).toMatchObject({ state: "no-access", noAccess: "At a glance" });
    expect(asked).toEqual([]);
  });

  it("names a widget slug the catalog no longer has", async () => {
    const { element } = await render("admin-kit-gone");
    expect(element.type).toBe(WidgetFrame);
    expect(element.props).toMatchObject({ state: "error" });
  });

  it("renders quick actions as create tiles with the sidebar's collection icons", async () => {
    const { element } = await render("admin-kit-create");
    expect(element.type).toBe(views.ActionsView);
    expect(Object.keys(element.props.icons as object)).toEqual(["quoteRequests"]);
    expect(rendered.props).toMatchObject({ Component: "./icons#Quote" });
  });

  it("passes a record list its link label and row glyph", async () => {
    const { element } = await render("admin-kit-leads");
    expect(element.type).toBe(views.RowsView);
    expect(element.props).toMatchObject({ linkLabel: "View leads", glyph: "person" });
  });

  it("gives a queue the waiting summary and the default link label", async () => {
    const { element } = await render("admin-kit-waiting");
    expect(element.props).toMatchObject({ summary: "queueWaiting" });
    expect(element.props.linkLabel).toBeUndefined();
  });

  it("renders a custom widget with the range and its data", async () => {
    const { element } = await render("admin-kit-chart");
    expect(element.type).toBe(WidgetBoundary);
    expect(element.props).toEqual({ frame: { title: "Chart" }, children: "custom" });
    expect(rendered.props).toMatchObject({
      Component: "./Chart#Chart",
      serverProps: { widgetData: {}, range: { days: 30 } },
    });
  });
});

describe("KitWidget under next dev", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("finishes the widget's reads before it renders", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { element, asked } = await render("admin-kit-requests");

    expect(asked.length).toBeGreaterThan(0);
    expect(element.type).toBe(views.SeriesView);
    await expect(Promise.race([element.props.data, "still reading"])).resolves.toEqual({
      state: "empty",
    });
  });
});
