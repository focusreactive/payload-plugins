import { panelUser } from "@focus-reactive/payload-plugin-guard";
import { workflowsPlugin } from "@focus-reactive/payload-plugin-workflows";
import type {
  Config,
  Plugin,
  PayloadRequest,
  SanitizedConfig,
  SanitizedPermissions,
  WidgetInstance,
} from "payload";
import { readFileSync } from "node:fs";

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminKitOptions, DashboardOptions, WidgetSpec } from "../src/types";
import { ACCESS } from "./gates";

const access = vi.hoisted(() => ({
  readable: ["quoteRequests", "page"] as string[],
  calls: 0,
}));

vi.mock("payload", async (original) => ({
  ...(await original<typeof import("payload")>()),
  getAccessResults: vi.fn(async () => {
    access.calls += 1;
    return {
      collections: Object.fromEntries(access.readable.map((slug) => [slug, { read: true }])),
    } as unknown as SanitizedPermissions;
  }),
}));

const { applyDashboard, dashboardWarnings, layoutFor, visibleLayout } =
  await import("../src/dashboard/config");
const { refusal } = await import("../src/dashboard/context");
const factories = await import("../src/dashboard/factories");
const { adminKitPlugin } = await import("../src/plugin");

const WORKFLOWS = "workflows-plugin";
const KIT_WIDGET = "@focus-reactive/payload-plugin-admin-kit/rsc#KitWidget";

const dashboard: DashboardOptions = {
  widgets: {
    quotes: factories.metric({
      label: "Quote requests",
      collection: "quoteRequests",
      date: "createdAt",
      compare: "previous-period",
    }),
    pagesUpdated: factories.metric({
      label: "Pages updated",
      collection: "page",
      date: "updatedAt",
    }),
    band: factories.metrics({ label: "Key numbers", items: ["quotes", "pagesUpdated"] }),
    team: factories.breakdown({
      label: "Team by role",
      collection: "users",
      groupBy: "role",
      roles: ["admin"],
    }),
    create: factories.quickActions({ label: "Quick create", span: 2 }),
    chart: factories.custom({
      label: "Sales chart",
      Component: "./Chart#Chart",
      roles: ["sales"],
    }),
  },
  layouts: {
    default: [{ widget: "create" }],
    editor: [
      { widget: "band" },
      { widget: "pagesUpdated" },
      { widget: "quotes" },
      { widget: "team" },
      { widget: "chart" },
      { payloadWidget: WORKFLOWS, data: { scope: "mine" } },
    ],
    admin: [{ payloadWidget: WORKFLOWS }, { widget: "team" }],
  },
};

const options: AdminKitOptions = { dashboard };

const baseConfig = (extra: Partial<Config> = {}) =>
  ({
    collections: [{ slug: "pages", fields: [], versions: { drafts: true } }],
    ...extra,
  }) as unknown as Config;

const kit = (kitOptions: AdminKitOptions = options): Plugin =>
  Object.assign((config: Config) => applyDashboard(config, kitOptions), { order: 100 });

const workflows = () =>
  workflowsPlugin({
    access: { view: panelUser, start: panelUser, fire: panelUser, abort: panelUser },
    workflows: [
      {
        name: "review",
        title: "Review",
        collections: ["pages"],
        initialStage: "drafting",
        stages: [{ name: "drafting", title: "Drafting" }],
      },
    ],
  } as never);

// buildConfig sorts plugins by `order` before applying them (payload/dist/config/build.js).
const build = (plugins: Plugin[]) =>
  [...plugins]
    .sort((a, b) => ((a as { order?: number }).order ?? 0) - ((b as { order?: number }).order ?? 0))
    .reduce<Promise<Config>>(
      async (config, plugin) => plugin(await config),
      Promise.resolve(baseConfig())
    );

const layoutOf = async (config: Config, user: unknown): Promise<WidgetInstance[]> => {
  const layout = config.admin?.dashboard?.defaultLayout;
  return typeof layout === "function"
    ? layout({ req: { user } as PayloadRequest })
    : (layout ?? []);
};

const slugsIn = async (config: Config, user: unknown) =>
  (await layoutOf(config, user)).map((item) => item.widgetSlug);

const slugs = (config: Config) =>
  (config.admin?.dashboard?.widgets ?? []).map((widget) => widget.slug);
const count = (items: string[], slug: string) => items.filter((item) => item === slug).length;

const users = {
  editor: { id: 1, role: "editor" },
  admin: { id: 2, roles: ["admin"] },
  author: { id: 3, role: "author" },
  anonymous: null,
};

beforeEach(() => {
  access.readable = ["quoteRequests", "page"];
  access.calls = 0;
});

describe("factories", () => {
  it("return the spec as data, tagged with its kind", () => {
    expect(factories.stale({ label: "Stale", collections: ["page"], days: 90 })).toEqual({
      kind: "stale",
      label: "Stale",
      collections: ["page"],
      days: 90,
    });
    expect(
      factories.heatmap({ label: "When", collection: "quoteRequests", date: "createdAt" })
    ).toMatchObject({ kind: "heatmap" });
  });
});

describe("layoutFor", () => {
  it("takes the first of the viewer's roles that has a layout, else default", () => {
    const { layouts } = dashboard;
    expect(layoutFor(layouts, ["author", "editor", "admin"])).toBe(layouts.editor);
    expect(layoutFor(layouts, ["author"])).toBe(layouts.default);
    expect(layoutFor(layouts, [])).toBe(layouts.default);
  });
});

describe("applyDashboard", () => {
  it("registers one Payload widget per catalog key, rendered by KitWidget", () => {
    const config = applyDashboard(baseConfig(), options);
    const widgets = config.admin?.dashboard?.widgets ?? [];
    expect(widgets.map((widget) => widget.slug)).toEqual([
      "admin-kit-quotes",
      "admin-kit-pagesUpdated",
      "admin-kit-band",
      "admin-kit-team",
      "admin-kit-create",
      "admin-kit-chart",
    ]);
    expect(widgets.every((widget) => widget.Component === KIT_WIDGET)).toBe(true);
    expect(widgets[0]).toMatchObject({ label: "Quote requests" });
  });

  it("puts the project's own widget component in the import map", () => {
    const config = applyDashboard(baseConfig(), options);
    expect(Object.values(config.admin?.dependencies ?? {})).toContainEqual({
      path: "./Chart#Chart",
      type: "component",
    });
  });

  it("throws when another widget already uses a kit slug", () => {
    const taken = baseConfig({
      admin: { dashboard: { widgets: [{ slug: "admin-kit-team", Component: "./Mine#Mine" }] } },
    });
    expect(() => applyDashboard(taken, options)).toThrow(/admin-kit-team/u);
  });

  it("throws when a layout shows a Payload widget named like a catalog key", () => {
    const widgets = options.dashboard?.widgets ?? {};
    const withPayloadWidget = (payloadWidget: string) => () =>
      applyDashboard(baseConfig(), {
        ...options,
        dashboard: {
          widgets,
          layouts: { default: [], editor: [{ payloadWidget }] },
        },
      });
    expect(withPayloadWidget("team")).toThrow(/"team".*Rename/u);
    expect(withPayloadWidget("collections")).not.toThrow();
  });

  it("throws on a grid that cannot hold a widget's span", () => {
    const { widgets } = dashboard;
    const grid = (extra: Partial<DashboardOptions>) => () =>
      applyDashboard(baseConfig(), {
        dashboard: { widgets, layouts: { default: [] }, ...extra },
      });

    expect(grid({ columns: 0 })).toThrow("dashboard.columns is 0");
    expect(grid({ columns: 2.5 })).toThrow("dashboard.columns is 2.5");
    expect(grid({ columns: 1 })).toThrow('dashboard widget "create" has span 2');
    expect(grid({ layouts: { default: [], editor: [{ widget: "team", span: 5 }] } })).toThrow(
      '"team" in dashboard layout "editor" has span 5. Use a whole number from 1 to 4'
    );
    expect(grid({ columns: 6, layouts: { default: [{ widget: "team", span: 6 }] } })).not.toThrow();
  });

  it("registers each widget once and adds the header once when applied twice", () => {
    const twice = applyDashboard(applyDashboard(baseConfig(), options), options);
    const registered = slugs(twice);
    expect(new Set(registered).size).toBe(registered.length);
    const before = twice.admin?.components?.beforeDashboard ?? [];
    expect(before.filter((item) => String(item).endsWith("#DashboardHeader"))).toHaveLength(1);
  });

  it("maps catalog keys to kit slugs and passes Payload widgets through", async () => {
    access.readable = ["quoteRequests", "page", "users"];
    const config = applyDashboard(baseConfig(), options);
    expect(await layoutOf(config, users.editor)).toEqual([
      { widgetSlug: "admin-kit-band", width: "full" },
      { widgetSlug: "admin-kit-pagesUpdated", width: "full" },
      { widgetSlug: "admin-kit-quotes", width: "full" },
      { widgetSlug: WORKFLOWS, width: "full", data: { scope: "mine" } },
    ]);
    expect(await layoutOf(config, users.anonymous)).toEqual([
      { widgetSlug: "admin-kit-create", width: "full" },
    ]);
  });

  it("leaves out widgets on collections the viewer cannot read and custom widgets for other roles", async () => {
    access.readable = ["page"];
    const config = applyDashboard(baseConfig(), options);
    expect(await slugsIn(config, users.editor)).toEqual([
      "admin-kit-band",
      "admin-kit-pagesUpdated",
      WORKFLOWS,
    ]);
    expect(access.calls).toBe(1);
  });

  it("keeps a role-limited widget for a viewer with that role", async () => {
    access.readable = ["users"];
    const config = applyDashboard(baseConfig(), options);
    expect(await slugsIn(config, users.admin)).toEqual([WORKFLOWS, "admin-kit-team"]);
  });

  it("does not read permissions for a layout that needs none", async () => {
    const config = applyDashboard(baseConfig(), options);
    await layoutOf(config, users.author);
    expect(access.calls).toBe(0);
  });

  it("uses the project's roles function", async () => {
    access.readable = ["users"];
    const config = applyDashboard(baseConfig(), { ...options, roles: () => ["admin"] });
    expect(await slugsIn(config, users.author)).toEqual([WORKFLOWS, "admin-kit-team"]);
  });

  it("adds the dashboard header before the grid", () => {
    const config = applyDashboard(baseConfig(), options);
    expect(config.admin?.components?.beforeDashboard).toEqual([
      "@focus-reactive/payload-plugin-admin-kit/rsc#DashboardHeader",
    ]);
  });

  it("leaves the dashboard alone without a dashboard option", () => {
    const config = baseConfig({ admin: { dashboard: { widgets: [], defaultLayout: [] } } });
    expect(applyDashboard(config, {})).toBe(config);
  });
});

describe("with the workflows widget", () => {
  it("gives the same layouts in either plugin order, the widget once where placed and absent where omitted", async () => {
    const first = await build([workflows(), kit()]);
    const second = await build([kit(), workflows()]);
    expect(count(slugs(first), WORKFLOWS)).toBe(1);
    expect(slugs(first)).toEqual(slugs(second));
    for (const user of Object.values(users)) {
      expect(await slugsIn(first, user)).toEqual(await slugsIn(second, user));
    }
    expect(count(await slugsIn(first, users.editor), WORKFLOWS)).toBe(1);
    expect(count(await slugsIn(first, users.admin), WORKFLOWS)).toBe(1);
    expect(count(await slugsIn(first, users.author), WORKFLOWS)).toBe(0);
  });

  it("keeps the widget registered once and at most once per layout when applied kit first", async () => {
    const config = await workflows()(await kit()(baseConfig()));
    expect(count(slugs(config), WORKFLOWS)).toBe(1);
    for (const user of Object.values(users)) {
      expect(count(await slugsIn(config, user), WORKFLOWS)).toBeLessThanOrEqual(1);
    }
  });
});

describe("widget gallery removed", () => {
  it("registers no gallery view, component or sidebar link", async () => {
    const config = await adminKitPlugin({ ...options, access: ACCESS, sidebar: { sections: [] } })(
      baseConfig()
    );

    expect(JSON.stringify(config.admin?.components ?? {})).not.toMatch(/gallery/iu);
    expect(Object.keys(config.admin?.components?.views ?? {})).toEqual([]);
  });
});

describe("Payload's dashboard edit menu", () => {
  it("is hidden by the kit's dashboard CSS, separator included", () => {
    const css = readFileSync(new URL("../src/dashboard/dashboard.css", import.meta.url), "utf-8");

    expect(css).toMatch(
      /\.step-nav:has\(\.dashboard-breadcrumb-select\) > :not\(\.step-nav__home\) \{\s*display: none;/u
    );
  });
});

describe("visibleLayout", () => {
  it("keeps the role's layout in order, minus widgets the viewer is refused", () => {
    const permissions = {
      collections: { page: { read: true } },
    } as unknown as SanitizedPermissions;

    expect(
      visibleLayout(dashboard, { options, roles: ["editor"], permissions }).map((item) =>
        "widget" in item ? item.widget : item.payloadWidget
      )
    ).toEqual(["band", "pagesUpdated", WORKFLOWS]);
  });
});

describe("refusal", () => {
  const { contentHealth, metric, queue, quickActions, recent, scheduled, stale } = factories;
  const withQueue: AdminKitOptions = {
    queues: { review: { collection: "page", preset: "In review", label: "In review" } },
  };
  const collections = ["page", "post"];
  const reason = (
    spec: WidgetSpec,
    entities: { collections?: object; globals?: object },
    viewer: { roles?: string[]; options?: AdminKitOptions } = {}
  ) =>
    refusal(spec, {
      options: viewer.options ?? withQueue,
      roles: viewer.roles ?? [],
      permissions: entities as unknown as SanitizedPermissions,
    })?.reason;

  it.each([
    ["metric", metric({ label: "W", collection: "page" }), "read"],
    ["queue", queue({ label: "W", queue: "review" }), "read"],
    [
      "contentHealth",
      contentHealth({ label: "W", checks: [{ label: "C", collection: "page", where: {} }] }),
      "read",
    ],
    ["recent", recent({ label: "W", collections }), "read"],
    ["stale", stale({ label: "W", collections, days: 30 }), "read"],
    ["quickActions", quickActions({ label: "W", collections }), "create"],
    ["scheduled", scheduled({ label: "W", collections, globals: [] }), "update"],
  ] as const)(
    "asks for the access a %s widget needs on one of its collections",
    (_kind, spec, needed) => {
      expect(reason(spec, {})).toBe("collection");
      expect(
        reason(spec, { collections: { page: { read: true, [needed]: true } } })
      ).toBeUndefined();
      expect(reason(spec, { collections: { other: { read: true, [needed]: true } } })).toBe(
        "collection"
      );
      if (needed !== "read") {
        expect(reason(spec, { collections: { page: { read: true } } })).toBe("collection");
        expect(reason(spec, { collections: { page: { [needed]: true } } })).toBe("collection");
      }
    }
  );

  it("shows a schedule to a viewer who may update a global in its scope", () => {
    const updatable = { globals: { header: { read: true, update: true } } };
    expect(reason(scheduled({ label: "W", collections }), updatable)).toBeUndefined();
    expect(
      reason(scheduled({ label: "W", collections, globals: ["header"] }), updatable)
    ).toBeUndefined();
    expect(reason(scheduled({ label: "W", collections, globals: ["footer"] }), updatable)).toBe(
      "collection"
    );
  });

  it("takes quick actions from the create menu, with each entry's roles", () => {
    const menu = { create: { collections: [{ collection: "page", roles: ["admin"] }] } };
    const creatable = { collections: { page: { read: true, create: true } } };
    const spec = quickActions({ label: "W" });
    expect(reason(spec, creatable, { options: menu, roles: ["admin"] })).toBeUndefined();
    expect(reason(spec, creatable, { options: menu, roles: ["editor"] })).toBe("collection");
  });

  it("refuses no widget that names no collection", () => {
    for (const spec of [
      quickActions({ label: "W" }),
      scheduled({ label: "W" }),
      queue({ label: "W", queue: "gone" }),
      metric({ label: "W", load: async () => ({ value: 1 }) }),
    ]) {
      expect(reason(spec, {})).toBeUndefined();
    }
  });
});

describe("dashboardWarnings", () => {
  const sanitized = () =>
    ({
      collections: [
        { slug: "page", timestamps: true },
        { slug: "plain", timestamps: false },
      ],
      globals: [],
      admin: { dashboard: { widgets: [{ slug: "collections" }, { slug: WORKFLOWS }] } },
    }) as unknown as SanitizedConfig;

  it("names a layout entry that no catalog key or Payload widget matches", () => {
    const warnings = dashboardWarnings(sanitized(), {
      dashboard: {
        widgets: { create: factories.quickActions({ label: "Create" }) },
        layouts: {
          default: [
            { widget: "create" },
            { widget: "typo" },
            { payloadWidget: "collections" },
            { payloadWidget: "missing" },
          ],
        },
      },
    });
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toContain('"typo"');
    expect(warnings[1]).toContain('"missing"');
    expect(dashboardWarnings(sanitized(), {})).toEqual([]);
  });

  it("names a metrics item that is not a metric in the catalog", () => {
    const warnings = dashboardWarnings(sanitized(), {
      dashboard: {
        widgets: {
          create: factories.quickActions({ label: "Create" }),
          band: factories.metrics({ label: "Band", items: ["create", "nope"] }),
        },
        layouts: { default: [] },
      },
    });
    expect(warnings).toEqual([
      expect.stringContaining('"band" lists "create"'),
      expect.stringContaining('"band" lists "nope"'),
    ]);
  });

  it("names a widget's unknown collection, global and queue", () => {
    const config = { ...sanitized(), globals: [{ slug: "header" }] } as unknown as SanitizedConfig;
    const { contentHealth, metric, queue, quickActions, recent, scheduled, stale } = factories;
    const warnings = dashboardWarnings(config, {
      queues: { review: { collection: "page", preset: "In review", label: "In review" } },
      dashboard: {
        widgets: {
          fine: metric({ label: "Fine", collection: "page" }),
          loaded: metric({ label: "Loaded", load: async () => ({ value: 1 }) }),
          review: queue({ label: "Review", queue: "review" }),
          count: metric({ label: "Count", collection: "pgae" }),
          health: contentHealth({
            label: "Health",
            checks: [
              { label: "Fine", collection: "page", where: {} },
              { label: "Typo", collection: "pagse", where: {} },
            ],
          }),
          create: quickActions({ label: "Create", collections: ["page", { collection: "quote" }] }),
          recent: recent({ label: "Recent", collections: ["page", "post"] }),
          stale: stale({ label: "Stale", collections: ["psot"], days: 30 }),
          upcoming: scheduled({
            label: "Soon",
            collections: ["paeg"],
            globals: ["header", "foot"],
          }),
          todo: queue({ label: "To do", queue: "reveiw" }),
        },
        layouts: { default: [] },
      },
    });
    expect(warnings).toEqual([
      expect.stringContaining('"count" names the collection "pgae"'),
      expect.stringContaining('"health" names the collection "pagse"'),
      expect.stringContaining('"create" names the collection "quote"'),
      expect.stringContaining('"recent" names the collection "post"'),
      expect.stringContaining('"stale" names the collection "psot"'),
      expect.stringContaining('"upcoming" names the collection "paeg"'),
      expect.stringContaining('"upcoming" names the global "foot"'),
      expect.stringContaining('"todo" names the queue "reveiw"'),
    ]);
  });

  it("names a default range the chips don't offer, and ranges that aren't whole days", () => {
    const warn = (range: { ranges?: number[]; defaultRange?: number }) =>
      dashboardWarnings(sanitized(), {
        dashboard: { widgets: {}, layouts: { default: [] }, ...range },
      });
    expect(warn({ ranges: [7, 14, 28] })).toEqual([]);
    expect(warn({ ranges: [7, 14, 28], defaultRange: 30 })).toEqual([
      expect.stringContaining(
        "defaultRange 30 is not in dashboard.ranges, so the dashboard opens on 7 days"
      ),
    ]);
    expect(warn({ defaultRange: 14 })).toEqual([expect.stringContaining("opens on 30 days")]);
    expect(warn({ ranges: [] })).toEqual([expect.stringContaining("dashboard.ranges is []")]);
    expect(warn({ ranges: [7, 0, 1.5] })).toEqual([
      expect.stringContaining("dashboard.ranges is [7, 0, 1.5]"),
    ]);
  });

  it("names a stale or recent collection that has no timestamps", () => {
    const warnings = dashboardWarnings(sanitized(), {
      dashboard: {
        widgets: {
          stale: factories.stale({ label: "Stale", collections: ["page", "plain"], days: 30 }),
          recent: factories.recent({ label: "Recent", collections: ["plain"] }),
        },
        layouts: { default: [] },
      },
    });
    expect(warnings).toEqual([
      expect.stringContaining('"stale" lists "plain"'),
      expect.stringContaining('"recent" lists "plain"'),
    ]);
  });
});
