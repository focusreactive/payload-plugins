import { describe, expect, it } from "vitest";

import {
  defaultWidth,
  newDefaults,
  recordedDefaults,
  slugOfId,
  storedLayout,
  toggleWidget,
} from "../src/dashboard/layout";
import * as factories from "../src/dashboard/factories";
import type { LayoutPref } from "../src/types";

const item = (slug: string, suffix: number | string, width: LayoutPref["width"] = "small") => ({
  id: `${slug}-${suffix}`,
  width,
  minWidth: "x-small" as const,
  maxWidth: "full" as const,
});

const roleLayout: LayoutPref[] = [
  item("admin-kit-band", 0, "full"),
  item("admin-kit-quotes", 1, "medium"),
  { ...item("workflows", 2, "full"), data: { scope: "mine" } },
  item("admin-kit-recent", 3),
];

describe("slugOfId", () => {
  it("recovers the widget slug the way Payload does, dashes in the slug included", () => {
    expect(slugOfId("admin-kit-quote-trend-1733140000000")).toBe("admin-kit-quote-trend");
    expect(slugOfId("workflows-2")).toBe("workflows");
  });
});

describe("toggleWidget", () => {
  const layout = [
    item("admin-kit-band", 0, "full"),
    item("workflows", 1, "full"),
    item("admin-kit-recent", 2),
  ];

  it("off removes every instance of the widget and keeps the rest in place", () => {
    const doubled = [...layout, item("admin-kit-recent", 9)];
    const next = toggleWidget(
      doubled,
      { slug: "admin-kit-recent", defaultWidth: "small" },
      {
        on: false,
        roleLayout,
        now: 5,
      }
    );
    expect(next.map((entry) => entry.id)).toEqual(["admin-kit-band-0", "workflows-1"]);
  });

  it("off removes a Payload widget by its own slug", () => {
    const next = toggleWidget(
      layout,
      { slug: "workflows", defaultWidth: "full" },
      {
        on: false,
        roleLayout,
        now: 5,
      }
    );
    expect(next.map((entry) => entry.id)).toEqual(["admin-kit-band-0", "admin-kit-recent-2"]);
  });

  it("on with a role default lands after its nearest preceding default, at the role width", () => {
    const next = toggleWidget(
      layout,
      { slug: "admin-kit-quotes", defaultWidth: "medium" },
      { on: true, roleLayout, now: 7 }
    );
    expect(next.map((entry) => entry.id)).toEqual([
      "admin-kit-band-0",
      "admin-kit-quotes-7",
      "workflows-1",
      "admin-kit-recent-2",
    ]);
    expect(next[1]).toEqual({
      id: "admin-kit-quotes-7",
      width: "medium",
      minWidth: "x-small",
      maxWidth: "full",
    });
  });

  it("on brings back the data the role's layout gives a widget", () => {
    const workflows = { slug: "workflows", defaultWidth: "full" as const };
    const hidden = toggleWidget(layout, workflows, { on: false, roleLayout, now: 7 });
    const shown = toggleWidget(hidden, workflows, { on: true, roleLayout, now: 8 });
    expect(shown[1]).toEqual({ ...item("workflows", 8, "full"), data: { scope: "mine" } });
  });

  it("on brings back every place the role's layout gives the widget, each with its own width and data", () => {
    const twice: LayoutPref[] = [
      item("admin-kit-band", 0, "full"),
      { ...item("workflows", 1, "small"), data: { scope: "mine" } },
      item("admin-kit-recent", 2),
      { ...item("workflows", 3, "large"), data: { scope: "team" } },
    ];
    const workflows = { slug: "workflows", defaultWidth: "full" as const };
    const hidden = toggleWidget(twice, workflows, { on: false, roleLayout: twice, now: 7 });
    const shown = toggleWidget(hidden, workflows, { on: true, roleLayout: twice, now: 8 });

    expect(shown.map(({ width, data }) => [width, data])).toEqual(
      twice.map(({ width, data }) => [width, data])
    );
    expect(shown.map(({ id }) => slugOfId(id))).toEqual(twice.map(({ id }) => slugOfId(id)));
    expect(new Set(shown.map(({ id }) => id)).size).toBe(4);
  });

  it.each(["a", "b"])("on puts %s back between the places of another repeated widget", (slug) => {
    const mixed = [item("a", 0), item("b", 1), item("a", 2), item("b", 3)];
    const widget = { slug, defaultWidth: "small" as const };
    const hidden = toggleWidget(mixed, widget, { on: false, roleLayout: mixed, now: 7 });
    const shown = toggleWidget(hidden, widget, { on: true, roleLayout: mixed, now: 8 });

    expect(shown.map(({ id }) => slugOfId(id))).toEqual(["a", "b", "a", "b"]);
  });

  it("on with a role default whose predecessors are all gone lands first", () => {
    const next = toggleWidget(
      [item("admin-kit-recent", 2)],
      { slug: "admin-kit-band", defaultWidth: "full" },
      { on: true, roleLayout, now: 7 }
    );
    expect(next.map((entry) => entry.id)).toEqual(["admin-kit-band-7", "admin-kit-recent-2"]);
  });

  it("on outside the role default appends with the widget's width and its min and max", () => {
    const next = toggleWidget(
      layout,
      { slug: "admin-kit-heat", defaultWidth: "large", minWidth: "medium", maxWidth: "large" },
      { on: true, roleLayout, now: 8 }
    );
    expect(next.at(-1)).toEqual({
      id: "admin-kit-heat-8",
      width: "large",
      minWidth: "medium",
      maxWidth: "large",
    });
    expect(next).toHaveLength(4);
  });

  it("on for a widget already shown changes nothing", () => {
    const next = toggleWidget(
      layout,
      { slug: "admin-kit-recent", defaultWidth: "small" },
      {
        on: true,
        roleLayout,
        now: 8,
      }
    );
    expect(next).toEqual(layout);
  });

  it("keeps ids Payload can read back", () => {
    const next = toggleWidget(
      layout,
      { slug: "admin-kit-quote-trend", defaultWidth: "large" },
      { on: true, roleLayout, now: 1_733_140_000_000 }
    );
    expect(next.map((entry) => slugOfId(entry.id))).toEqual([
      "admin-kit-band",
      "workflows",
      "admin-kit-recent",
      "admin-kit-quote-trend",
    ]);
  });
});

describe("defaultWidth", () => {
  it("gives metrics full, charts and photos large, everything else small", () => {
    expect(defaultWidth(factories.metrics({ label: "Band", items: [] }))).toBe("full");
    expect(
      defaultWidth(
        factories.timeSeries({ label: "Trend", collection: "quotes", date: "createdAt" })
      )
    ).toBe("large");
    expect(
      defaultWidth(factories.heatmap({ label: "Heat", collection: "quotes", date: "createdAt" }))
    ).toBe("large");
    expect(
      defaultWidth(factories.photoCard({ label: "Photo", collection: "products", image: "image" }))
    ).toBe("large");
    expect(defaultWidth(factories.metric({ label: "Count", collection: "quotes" }))).toBe("small");
    expect(defaultWidth(factories.recent({ label: "Recent", collections: ["page"] }))).toBe(
      "small"
    );
  });

  it("raises to minWidth and caps a custom widget at maxWidth", () => {
    expect(
      defaultWidth(factories.metric({ label: "Count", collection: "quotes", minWidth: "medium" }))
    ).toBe("medium");
    expect(
      defaultWidth(
        factories.custom({
          label: "Mine",
          Component: "./Mine#Mine",
          minWidth: "x-large",
          maxWidth: "medium",
        })
      )
    ).toBe("medium");
  });
});

const slugFor = (key: string) => (key === "workflows" ? key : `admin-kit-${key}`);

describe("newDefaults", () => {
  const roleDefaults = ["band", "quotes", "workflows"];

  it("is empty when nothing is saved or the saved layout is the role default", () => {
    expect(newDefaults({ saved: undefined, roleDefaults, slugFor })).toEqual([]);
    expect(
      newDefaults({ saved: { layouts: null, adminKit: { defaults: [] } }, roleDefaults, slugFor })
    ).toEqual([]);
  });

  it("lists role defaults neither in the layout nor recorded as seen", () => {
    expect(
      newDefaults({
        saved: { layouts: [item("admin-kit-band", 0)], adminKit: { defaults: ["band", "quotes"] } },
        roleDefaults,
        slugFor,
      })
    ).toEqual(["workflows"]);
  });

  it("reads past a malformed stored value", () => {
    expect(newDefaults({ saved: { layouts: [null] }, roleDefaults, slugFor })).toEqual(
      roleDefaults
    );
    expect(
      newDefaults({
        saved: { layouts: [item("admin-kit-band", 0)], adminKit: { defaults: {} } },
        roleDefaults,
        slugFor,
      })
    ).toEqual(["quotes", "workflows"]);
  });

  it("flags every missing role default once for a layout saved before the kit's settings", () => {
    expect(
      newDefaults({ saved: { layouts: [item("admin-kit-band", 0)] }, roleDefaults, slugFor })
    ).toEqual(["quotes", "workflows"]);
  });
});

describe("storedLayout", () => {
  it("keeps only layout items with a string id, and defaults only as a list of strings", () => {
    expect(
      storedLayout({ layouts: [null, 3, { width: "small" }, item("admin-kit-band", 0)] })
    ).toEqual({ layouts: [item("admin-kit-band", 0)], defaults: [] });
    expect(storedLayout({ layouts: [], adminKit: { defaults: {} } })).toEqual({
      layouts: [],
      defaults: [],
    });
    expect(storedLayout({ layouts: null, adminKit: { defaults: ["band", 2] } })).toEqual({
      layouts: undefined,
      defaults: [],
    });
    expect(storedLayout("broken")).toEqual({ layouts: undefined, defaults: [] });
  });
});

describe("recordedDefaults", () => {
  it("records every current default but the still-new ones, plus the toggled key", () => {
    expect(
      recordedDefaults({
        recorded: [],
        roleDefaults: ["band", "quotes", "workflows"],
        newDefaults: ["quotes", "workflows"],
        toggled: "recent",
      })
    ).toEqual(["band", "recent"]);
  });

  it("clears one new default when it is toggled and keeps earlier records", () => {
    expect(
      recordedDefaults({
        recorded: ["band", "gone"],
        roleDefaults: ["band", "quotes", "workflows"],
        newDefaults: ["quotes", "workflows"],
        toggled: "quotes",
      })
    ).toEqual(["band", "gone", "quotes"]);
  });
});
