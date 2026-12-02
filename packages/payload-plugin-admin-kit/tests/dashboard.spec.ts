import { workflowsPlugin } from "@focus-reactive/payload-plugin-workflows";
import type { Config, Plugin, PayloadRequest, SanitizedConfig, WidgetInstance } from "payload";
import { describe, expect, it } from "vitest";

import { applyDashboard, dashboardWarnings, layoutFor, WIDGETS } from "../src/dashboard/config.js";
import type {
  LegacyAdminKitOptions as AdminKitOptions,
  LegacyDashboardOptions as DashboardOptions,
} from "../src/types.js";

const WORKFLOWS = "workflows-plugin";

const layouts = {
  default: [{ widgetSlug: WIDGETS.quickCreate, width: "small" }],
  editor: [
    { widgetSlug: WIDGETS.workQueue, width: "medium", data: { queue: "review" } },
    { widgetSlug: WORKFLOWS, width: "full" },
  ],
  admin: [
    { widgetSlug: WORKFLOWS, width: "full" },
    { widgetSlug: WIDGETS.recent, width: "medium" },
  ],
} as DashboardOptions["layouts"];

const options: AdminKitOptions = {
  queues: { review: { collection: "pages", preset: "Pages in review", label: "In review" } },
  dashboard: { layouts },
};

const baseConfig = (extra: Partial<Config> = {}) =>
  ({
    collections: [{ slug: "pages", fields: [], versions: { drafts: true } }],
    ...extra,
  }) as unknown as Config;

const kit = (kitOptions: AdminKitOptions = options): Plugin =>
  Object.assign((config: Config) => applyDashboard(config, kitOptions), { order: 100 });

const workflows = () =>
  workflowsPlugin({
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

const slugs = (config: Config) =>
  (config.admin?.dashboard?.widgets ?? []).map((widget) => widget.slug);
const count = (items: string[], slug: string) => items.filter((item) => item === slug).length;

const users = {
  editor: { id: 1, role: "editor" },
  admin: { id: 2, roles: ["admin"] },
  author: { id: 3, role: "author" },
  anonymous: null,
};

describe("layoutFor", () => {
  it("takes the first of the viewer's roles that has a layout, else default", () => {
    expect(layoutFor(layouts, ["author", "editor", "admin"])).toBe(layouts.editor);
    expect(layoutFor(layouts, ["author"])).toBe(layouts.default);
    expect(layoutFor(layouts, [])).toBe(layouts.default);
    expect(layoutFor(layouts, ["constructor"])).toBe(layouts.default);
  });
});

describe("applyDashboard", () => {
  it("resolves the layout from role, roles or nothing by default", async () => {
    const config = applyDashboard(baseConfig(), options);
    expect(await layoutOf(config, users.editor)).toBe(layouts.editor);
    expect(await layoutOf(config, users.admin)).toBe(layouts.admin);
    expect(await layoutOf(config, users.anonymous)).toBe(layouts.default);
  });

  it("uses the project's roles function", async () => {
    const config = applyDashboard(baseConfig(), { ...options, roles: () => ["admin"] });
    expect(await layoutOf(config, users.author)).toBe(layouts.admin);
  });

  it("registers the kit widgets and the project's, with a queue select", () => {
    const custom = { slug: "pages-per-day", Component: "./Chart#Chart" };
    const config = applyDashboard(baseConfig(), {
      ...options,
      dashboard: { layouts, widgets: [custom] },
    });
    expect(slugs(config)).toEqual([
      WIDGETS.workQueue,
      WIDGETS.quickCreate,
      WIDGETS.stale,
      WIDGETS.recent,
      "pages-per-day",
    ]);
    expect(config.admin?.dashboard?.widgets[0]?.fields).toEqual([
      expect.objectContaining({
        name: "queue",
        type: "select",
        options: [{ label: "In review", value: "review" }],
      }),
    ]);
  });

  it("registers the scheduled widget only when something schedules publishing", () => {
    const scheduled = baseConfig({
      globals: [{ slug: "header", fields: [], versions: { drafts: { schedulePublish: true } } }],
    } as Partial<Config>);
    expect(slugs(applyDashboard(scheduled, options))).toContain(WIDGETS.scheduled);
    expect(slugs(applyDashboard(baseConfig(), options))).not.toContain(WIDGETS.scheduled);
  });

  it("registers each widget once when applied twice", () => {
    const twice = applyDashboard(applyDashboard(baseConfig(), options), options);
    const registered = slugs(twice);
    expect(new Set(registered).size).toBe(registered.length);
  });

  it("leaves the dashboard alone without a dashboard option", () => {
    const dashboard = { widgets: [], defaultLayout: [] };
    const config = baseConfig({ admin: { dashboard } });
    expect(applyDashboard(config, { queues: options.queues })).toBe(config);
  });
});

describe("with the workflows widget", () => {
  it("gives the same layouts in either plugin order, the widget once where placed and absent where omitted", async () => {
    const first = await build([workflows(), kit()]);
    const second = await build([kit(), workflows()]);
    expect(count(slugs(first), WORKFLOWS)).toBe(1);
    expect(slugs(first)).toEqual(slugs(second));
    for (const user of Object.values(users)) {
      const layout = (await layoutOf(first, user)).map((item) => item.widgetSlug);
      expect(layout).toEqual((await layoutOf(second, user)).map((item) => item.widgetSlug));
    }
    const of = async (user: unknown) =>
      (await layoutOf(first, user)).map((item) => item.widgetSlug);
    expect(count(await of(users.editor), WORKFLOWS)).toBe(1);
    expect(count(await of(users.admin), WORKFLOWS)).toBe(1);
    expect(count(await of(users.author), WORKFLOWS)).toBe(0);
  });

  it("keeps the widget registered once and at most once per layout when applied kit first", async () => {
    const config = await workflows()(await kit()(baseConfig()));
    expect(count(slugs(config), WORKFLOWS)).toBe(1);
    for (const user of Object.values(users)) {
      const layout = (await layoutOf(config, user)).map((item) => item.widgetSlug);
      expect(count(layout, WORKFLOWS)).toBeLessThanOrEqual(1);
    }
  });
});

describe("dashboardWarnings", () => {
  it("names a layout widget nothing registers", () => {
    const config = {
      admin: { dashboard: { widgets: [{ slug: "collections" }, { slug: WIDGETS.quickCreate }] } },
    } as unknown as SanitizedConfig;
    const warnings = dashboardWarnings(config, {
      dashboard: {
        layouts: {
          default: [
            { widgetSlug: "collections", width: "full" },
            { widgetSlug: "typo", width: "small" },
          ],
        },
      },
    } as AdminKitOptions);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('"typo"');
    expect(dashboardWarnings(config, {})).toEqual([]);
  });

  it("names a stale or recent collection that has no timestamps", () => {
    const config = {
      collections: [
        { slug: "pages", timestamps: true },
        { slug: "plain", timestamps: false },
      ],
      admin: { dashboard: { widgets: [] } },
    } as unknown as SanitizedConfig;
    const warnings = dashboardWarnings(config, {
      dashboard: {
        layouts: { default: [] },
        stale: { collections: ["pages", "plain"], days: 30 },
        recent: { collections: ["plain"] },
      },
    } as AdminKitOptions);
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toContain('dashboard.stale.collections lists "plain"');
    expect(warnings[1]).toContain('dashboard.recent.collections lists "plain"');
  });
});
