import { describe, expect, it } from "vitest";

import { breakdown, metric, metrics, quickActions, timeSeries } from "../src/dashboard/factories";
import { fillRows, gridCss, itemSpan } from "../src/dashboard/grid";
import type { DashboardOptions } from "../src/types";

const dashboard = (columns?: number): DashboardOptions => ({
  ...(columns ? { columns } : {}),
  widgets: {
    band: metrics({ label: "Band", items: ["pages"] }),
    pages: metric({ label: "Pages", collection: "pages" }),
    trend: timeSeries({ label: "Trend", collection: "pages", date: "createdAt" }),
    team: breakdown({ label: "Team", collection: "users", groupBy: "role" }),
    create: quickActions({ label: "Create", span: 3 }),
  },
  layouts: { default: [] },
});

const spansOf = (columns?: number) =>
  Object.fromEntries(
    ["band", "pages", "trend", "team", "create"].map((widget) => [
      widget,
      itemSpan(dashboard(columns), { widget }),
    ])
  );

describe("itemSpan", () => {
  it("takes the layout item's span, then the widget's, then the default of its kind", () => {
    expect(itemSpan(dashboard(), { widget: "create", span: 1 })).toBe(1);
    expect(itemSpan(dashboard(), { widget: "create", span: "full" })).toBe(4);
    expect(spansOf()).toEqual({ band: 4, pages: 1, trend: 2, team: 1, create: 3 });
    expect(itemSpan(dashboard(), { payloadWidget: "workflows" })).toBe(4);
  });

  it("scales the defaults with the number of columns", () => {
    expect(spansOf(6)).toEqual({ band: 6, pages: 2, trend: 3, team: 2, create: 3 });
    expect(spansOf(3)).toMatchObject({ band: 3, pages: 1, trend: 2 });
  });
});

describe("fillRows", () => {
  it("keeps full rows as they are, however many widgets they hold", () => {
    expect(fillRows([4, 2, 2, 1, 1, 1, 1], 4)).toEqual([4, 2, 2, 1, 1, 1, 1]);
    expect(fillRows([1, 1, 1, 1, 1, 1, 1], 7)).toEqual([1, 1, 1, 1, 1, 1, 1]);
  });

  it("widens the narrowest widgets of a short row until it ends at the last column", () => {
    expect(fillRows([1, 1, 1], 4)).toEqual([1, 1, 2]);
    expect(fillRows([1, 1], 4)).toEqual([2, 2]);
    expect(fillRows([1], 4)).toEqual([4]);
    expect(fillRows([2, 1, 4], 4)).toEqual([2, 2, 4]);
  });
});

describe("gridCss", () => {
  it("places the nth widget, on two columns up to 1100 px and on all of them above", () => {
    const css = gridCss([4, 1, 1, 2], 4);
    const [tablet = "", desktop = ""] = css.split("@media (min-width:1101px)");

    expect(tablet).toContain("--admin-kit-columns:2");
    expect(tablet).toContain(":nth-child(1){--admin-kit-span:2}");
    expect(tablet).toContain(":nth-child(2){--admin-kit-span:1}");
    expect(tablet).toContain(":nth-child(4){--admin-kit-span:2}");
    expect(desktop).toContain("--admin-kit-columns:4");
    expect(desktop).toContain(":nth-child(4){--admin-kit-span:2}");
  });
});
