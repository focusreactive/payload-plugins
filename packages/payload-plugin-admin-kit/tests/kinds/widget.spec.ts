import type { WidgetServerProps } from "payload";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import {
  custom,
  metric,
  queue,
  quickActions,
  recordList,
  timeSeries,
} from "../../src/dashboard/factories.js";
import type { AdminKitOptions } from "../../src/types.js";
import { configReq, memoryLists, readable } from "../viewer-list-memory.js";

const rendered = vi.hoisted(() => ({ props: undefined as unknown }));
const memory = vi.hoisted(() => ({ lists: undefined as unknown }));

vi.mock("../../src/viewer-list.js", async (original) => ({
  ...(await original<typeof import("../../src/viewer-list.js")>()),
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

const { KitWidget } = await import("../../src/dashboard/KitWidget.js");
const views = await import("../../src/dashboard/views.js");
const { WidgetFrame } = await import("../../src/ui/frame/WidgetFrame.js");

const options: AdminKitOptions = {
  dashboard: {
    widgets: {
      requests: timeSeries({
        label: "Requests over time",
        collection: "quoteRequests",
        date: "createdAt",
        compare: "previous-period",
      }),
      team: metric({ label: "Team", collection: "users", roles: ["admin"] }),
      quotes: metric({ label: "Quote requests", collection: "quoteRequests" }),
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

const render = (slug: string, permissions = readable("quoteRequests"), query = {}) => {
  const req = configReq({
    collections: { quoteRequests: { label: "Quote request" }, users: {} },
    options,
    query,
  });
  const lists = memoryLists({});
  memory.lists = lists;
  const element = KitWidget({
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
    const { element, asked } = render("admin-kit-requests", undefined, { range: "7" });
    expect(element.type).toBe(views.SeriesView);
    expect(element.props).toMatchObject({
      title: "Requests over time",
      tone: "feature",
      skeleton: "chart",
      compare: true,
      until: "2026-12-03",
    });
    await expect(element.props.data).resolves.toEqual({ state: "empty" });
    expect(asked[0]?.args).toMatchObject({
      collection: "quoteRequests",
      window: { field: "createdAt", from: new Date("2026-11-19T00:00:00Z") },
    });
  });

  it("shows no access for a role the widget excludes, without reading", () => {
    const { element, asked } = render("admin-kit-team", readable("users"));
    expect(element.type).toBe(WidgetFrame);
    expect(element.props).toMatchObject({ state: "no-access", noAccess: "Team" });
    expect(asked).toEqual([]);
  });

  it("shows no access for a collection the viewer cannot read, without reading", () => {
    const { element, asked } = render("admin-kit-quotes", readable());
    expect(element.props).toMatchObject({ state: "no-access", noAccess: "Quote requests" });
    expect(asked).toEqual([]);
  });

  it("names a widget slug the catalog no longer has", () => {
    const { element } = render("admin-kit-gone");
    expect(element.type).toBe(WidgetFrame);
    expect(element.props).toMatchObject({ state: "error" });
  });

  it("renders quick actions as create tiles with the sidebar's collection icons", () => {
    const { element } = render("admin-kit-create");
    expect(element.type).toBe(views.ActionsView);
    expect(Object.keys(element.props.icons as object)).toEqual(["quoteRequests"]);
    expect(rendered.props).toMatchObject({ Component: "./icons#Quote" });
  });

  it("passes a record list its link label and row glyph", () => {
    const { element } = render("admin-kit-leads");
    expect(element.type).toBe(views.RowsView);
    expect(element.props).toMatchObject({ linkLabel: "View leads", glyph: "person" });
  });

  it("gives a queue the waiting summary and the default link label", () => {
    const { element } = render("admin-kit-waiting");
    expect(element.props).toMatchObject({ summary: "queueWaiting" });
    expect(element.props.linkLabel).toBeUndefined();
  });

  it("renders a custom widget with the range and its data", () => {
    const { element } = render("admin-kit-chart");
    expect(element).toBe("custom");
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
    const { element, asked } = render("admin-kit-requests");

    expect(element).toBeInstanceOf(Promise);
    const view = (await element) as unknown as { type: unknown; props: Record<string, unknown> };
    expect(asked.length).toBeGreaterThan(0);
    expect(view.type).toBe(views.SeriesView);
    await expect(view.props.data).resolves.toEqual({ state: "empty" });
  });
});
