import type { Config, Field, SanitizedConfig, Widget, WidgetInstance } from "payload";

import { NAMESPACE, RSC } from "../constants.js";
import { viewerRoles } from "../roles.js";
import type { AdminKitOptions, DashboardOptions } from "../types.js";
import type { DashboardKey } from "./translations.js";

export const WIDGETS = {
  workQueue: "admin-kit-work-queue",
  quickCreate: "admin-kit-quick-create",
  scheduled: "admin-kit-scheduled",
  stale: "admin-kit-stale",
  recent: "admin-kit-recent",
} as const;

const component = (name: string) => `${RSC}#${name}`;

const label =
  (key: DashboardKey): Widget["label"] =>
  ({ t }) =>
    (t as (key: string) => string)(`${NAMESPACE}:${key}`);

const schedulesPublish = (config: Config): boolean =>
  [...(config.collections ?? []), ...(config.globals ?? [])].some(({ versions }) => {
    const drafts = typeof versions === "object" ? versions.drafts : undefined;
    return typeof drafts === "object" && Boolean(drafts.schedulePublish);
  });

const queueFields = (options: AdminKitOptions): Field[] | undefined => {
  const queues = Object.entries(options.queues ?? {});
  if (queues.length === 0) {
    return undefined;
  }
  return [
    {
      name: "queue",
      type: "select",
      label: label("workQueueField") as never,
      options: queues.map(([key, queue]) => ({ label: queue.label, value: key })),
    },
  ];
};

const kitWidgets = (config: Config, options: AdminKitOptions): Widget[] => {
  const fields = queueFields(options);
  return [
    {
      slug: WIDGETS.workQueue,
      Component: component("WorkQueueWidget"),
      label: label("workQueueTitle"),
      minWidth: "medium",
      ...(fields ? { fields } : {}),
    },
    {
      slug: WIDGETS.quickCreate,
      Component: component("QuickCreateWidget"),
      label: label("quickCreateTitle"),
      minWidth: "small",
    },
    ...(schedulesPublish(config)
      ? [
          {
            slug: WIDGETS.scheduled,
            Component: component("ScheduledWidget"),
            label: label("scheduledTitle"),
            minWidth: "medium",
          } satisfies Widget,
        ]
      : []),
    {
      slug: WIDGETS.stale,
      Component: component("StaleWidget"),
      label: label("staleWidget"),
      minWidth: "medium",
    },
    {
      slug: WIDGETS.recent,
      Component: component("RecentActivityWidget"),
      label: label("recentTitle"),
      minWidth: "medium",
    },
  ];
};

export const layoutFor = (
  layouts: DashboardOptions["layouts"],
  roles: string[]
): WidgetInstance[] => {
  const role = roles.find((name) => Object.hasOwn(layouts, name));
  return (role ? layouts[role] : undefined) ?? layouts.default;
};

export const applyDashboard = (config: Config, options: AdminKitOptions): Config => {
  const { dashboard } = options;
  if (!dashboard) {
    return config;
  }
  const current = config.admin?.dashboard;
  const registered = new Set((current?.widgets ?? []).map((widget) => widget.slug));
  const added = [...kitWidgets(config, options), ...(dashboard.widgets ?? [])].filter((widget) => {
    if (registered.has(widget.slug)) {
      return false;
    }
    registered.add(widget.slug);
    return true;
  });
  return {
    ...config,
    admin: {
      ...config.admin,
      dashboard: {
        ...current,
        widgets: [...(current?.widgets ?? []), ...added],
        defaultLayout: ({ req }) => layoutFor(dashboard.layouts, viewerRoles(options, req.user)),
      },
    },
  };
};

const layoutWarnings = (config: SanitizedConfig, options: AdminKitOptions): string[] => {
  const layouts = options.dashboard?.layouts;
  if (!layouts) {
    return [];
  }
  const known = new Set((config.admin.dashboard?.widgets ?? []).map((widget) => widget.slug));
  return Object.entries(layouts).flatMap(([role, layout]) =>
    layout
      .filter((instance) => !known.has(instance.widgetSlug))
      .map(
        (instance) =>
          `admin-kit: dashboard layout "${role}" names the widget "${instance.widgetSlug}", which no plugin registers. Register it in dashboard.widgets or remove it from the layout.`
      )
  );
};

const timestampWarnings = (config: SanitizedConfig, options: AdminKitOptions): string[] =>
  (
    [
      ["stale", options.dashboard?.stale?.collections],
      ["recent", options.dashboard?.recent?.collections],
    ] as const
  ).flatMap(([widget, slugs]) =>
    (slugs ?? [])
      .filter((slug) =>
        config.collections.some((entry) => entry.slug === slug && entry.timestamps === false)
      )
      .map(
        (slug) =>
          `admin-kit: dashboard.${widget}.collections lists "${slug}", which has timestamps: false, so the ${widget} widget skips it.`
      )
  );

export const dashboardWarnings = (config: SanitizedConfig, options: AdminKitOptions): string[] => [
  ...layoutWarnings(config, options),
  ...timestampWarnings(config, options),
];
