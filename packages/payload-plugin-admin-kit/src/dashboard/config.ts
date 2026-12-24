import {
  type Config,
  getAccessResults,
  type PayloadRequest,
  type SanitizedConfig,
  type SanitizedPermissions,
  type Widget,
  type WidgetInstance,
} from "payload";

import { DEFAULT_RANGES, RSC, widgetSlug } from "../constants";
import { startRange } from "../data";
import { unknownNames } from "../names";
import { viewerRoles } from "../roles";
import { withDependencies } from "../sidebar/dependencies";
import type {
  AdminKitOptions,
  CreateEntry,
  DashboardLayouts,
  DashboardOptions,
  LayoutItem,
  WidgetSpec,
} from "../types";
import { refusal, specCollections, type WidgetViewer } from "./context";

const KIT_WIDGET = `${RSC}#KitWidget`;
const HEADER = `${RSC}#DashboardHeader`;

export const layoutFor = (layouts: DashboardLayouts, roles: string[]): LayoutItem[] => {
  const role = roles.find((name) => Object.hasOwn(layouts, name));
  return (role ? layouts[role] : undefined) ?? layouts.default;
};

const kitWidget = (key: string, spec: WidgetSpec): Widget => ({
  slug: widgetSlug(key),
  Component: KIT_WIDGET,
  label: spec.label,
  ...(spec.minWidth ? { minWidth: spec.minWidth } : {}),
  ...(spec.kind === "custom" && spec.maxWidth ? { maxWidth: spec.maxWidth } : {}),
});

const assertOwnKeys = ({ layouts, widgets }: DashboardOptions) => {
  for (const item of Object.values(layouts).flat()) {
    if ("payloadWidget" in item && Object.hasOwn(widgets, item.payloadWidget)) {
      throw new Error(
        `admin-kit: dashboard widget "${item.payloadWidget}" has the name of a Payload widget in dashboard.layouts, so the settings dialog cannot tell them apart. Rename the key in dashboard.widgets.`
      );
    }
  }
};

const registerWidgets = (current: Widget[], dashboard: DashboardOptions): Widget[] => {
  const added = Object.entries(dashboard.widgets).flatMap(([key, spec]) => {
    const slug = widgetSlug(key);
    const existing = current.find((widget) => widget.slug === slug);
    if (existing && existing.Component !== KIT_WIDGET) {
      throw new Error(
        `admin-kit: dashboard widget "${key}" cannot be registered: another widget already uses the slug "${slug}".`
      );
    }
    return existing ? [] : [kitWidget(key, spec)];
  });
  return [...current, ...added];
};

const specOf = (dashboard: DashboardOptions, item: LayoutItem): WidgetSpec | undefined =>
  "widget" in item && Object.hasOwn(dashboard.widgets, item.widget)
    ? dashboard.widgets[item.widget]
    : undefined;

export const visibleLayout = (dashboard: DashboardOptions, viewer: WidgetViewer): LayoutItem[] =>
  layoutFor(dashboard.layouts, viewer.roles).filter((item) => {
    const spec = specOf(dashboard, item);
    return !(spec && refusal(spec, viewer));
  });

const shownTo = async (
  dashboard: DashboardOptions,
  options: AdminKitOptions,
  req: PayloadRequest
): Promise<WidgetInstance[]> => {
  const roles = viewerRoles(options, req.user);
  const needed = layoutFor(dashboard.layouts, roles).some((item) => {
    const spec = specOf(dashboard, item);
    return spec && (spec.kind === "metrics" || specCollections(spec, options).length > 0);
  });
  const permissions: SanitizedPermissions | undefined = needed
    ? await getAccessResults({ req })
    : undefined;

  return visibleLayout(dashboard, { options, roles, permissions }).map((item): WidgetInstance =>
    "payloadWidget" in item
      ? {
          widgetSlug: item.payloadWidget,
          width: item.width,
          ...(item.data ? { data: item.data } : {}),
        }
      : { widgetSlug: widgetSlug(item.widget), width: item.width }
  );
};

const withHeader = (config: Config): Config => {
  const before = config.admin?.components?.beforeDashboard ?? [];
  if (before.includes(HEADER)) {
    return config;
  }
  return {
    ...config,
    admin: {
      ...config.admin,
      components: { ...config.admin?.components, beforeDashboard: [...before, HEADER] },
    },
  };
};

export const applyDashboard = (config: Config, options: AdminKitOptions): Config => {
  const { dashboard } = options;
  if (!dashboard) {
    return config;
  }
  assertOwnKeys(dashboard);
  const current = config.admin?.dashboard;
  const withWidgets: Config = {
    ...config,
    admin: {
      ...config.admin,
      dashboard: {
        ...current,
        widgets: registerWidgets(current?.widgets ?? [], dashboard),
        defaultLayout: ({ req }) => shownTo(dashboard, options, req),
      },
    },
  };
  return withDependencies(
    withHeader(withWidgets),
    Object.values(dashboard.widgets).flatMap((spec) => {
      if (spec.kind === "custom") {
        return [spec.Component];
      }
      return spec.kind === "metric" && spec.icon ? [spec.icon] : [];
    })
  );
};

const layoutWarnings = (config: SanitizedConfig, dashboard: DashboardOptions): string[] => {
  const registered = new Set((config.admin.dashboard?.widgets ?? []).map((widget) => widget.slug));
  return Object.entries(dashboard.layouts).flatMap(([role, layout]) =>
    layout.flatMap((item) => {
      if ("widget" in item) {
        return Object.hasOwn(dashboard.widgets, item.widget)
          ? []
          : [
              `admin-kit: dashboard layout "${role}" names the widget "${item.widget}", which is not in dashboard.widgets. Add it to the catalog or remove it from the layout.`,
            ];
      }
      return registered.has(item.payloadWidget)
        ? []
        : [
            `admin-kit: dashboard layout "${role}" names the Payload widget "${item.payloadWidget}", which no plugin registers. Register it or remove it from the layout.`,
          ];
    })
  );
};

const bandWarnings = (dashboard: DashboardOptions): string[] =>
  Object.entries(dashboard.widgets).flatMap(([key, spec]) =>
    spec.kind === "metrics"
      ? spec.items
          .filter((item) => dashboard.widgets[item]?.kind !== "metric")
          .map(
            (item) =>
              `admin-kit: dashboard widget "${key}" lists "${item}", which is not a metric in dashboard.widgets, so the band leaves it out.`
          )
      : []
  );

const createSlugs = (entries: CreateEntry[] = []) =>
  entries.map((entry) => (typeof entry === "string" ? entry : entry.collection));

const namesIn = (
  spec: WidgetSpec,
  options: AdminKitOptions
): Parameters<typeof unknownNames>[2] => {
  switch (spec.kind) {
    case "queue":
      return { queue: [spec.queue] };
    case "recent":
    case "stale":
      return { collection: spec.collections };
    case "scheduled":
      return { collection: spec.collections, global: spec.globals };
    case "quickActions":
      return { collection: createSlugs(spec.collections) };
    case "metric":
    case "metrics":
    case "timeSeries":
    case "breakdown":
    case "rankedList":
    case "recordList":
    case "contentHealth":
    case "photoCard":
    case "heatmap":
    case "custom":
      return { collection: specCollections(spec, options) };
    default:
      spec satisfies never;
      return {};
  }
};

const nameWarnings = (config: SanitizedConfig, options: AdminKitOptions): string[] =>
  Object.entries(options.dashboard?.widgets ?? {}).flatMap(([key, spec]) =>
    unknownNames(config, options, namesIn(spec, options)).map(
      (name) =>
        `admin-kit: dashboard widget "${key}" names ${name}, which does not exist. Fix it in dashboard.widgets.${key}.`
    )
  );

const timestampWarnings = (config: SanitizedConfig, dashboard: DashboardOptions): string[] =>
  Object.entries(dashboard.widgets).flatMap(([key, spec]) =>
    spec.kind === "stale" || spec.kind === "recent"
      ? spec.collections
          .filter((slug) =>
            config.collections.some((entry) => entry.slug === slug && entry.timestamps === false)
          )
          .map(
            (slug) =>
              `admin-kit: dashboard widget "${key}" lists "${slug}", which has timestamps: false, so the widget skips it.`
          )
      : []
  );

const rangeWarnings = (dashboard: DashboardOptions): string[] => {
  const ranges: readonly number[] = dashboard.ranges ?? DEFAULT_RANGES;
  const warnings: string[] = [];
  if (ranges.length === 0 || !ranges.every((days) => Number.isInteger(days) && days > 0)) {
    warnings.push(
      `admin-kit: dashboard.ranges is [${ranges.join(", ")}]; list one or more positive whole numbers of days.`
    );
  }
  const { defaultRange } = dashboard;
  if (defaultRange !== undefined && !ranges.includes(defaultRange)) {
    warnings.push(
      `admin-kit: dashboard.defaultRange ${defaultRange} is not in dashboard.ranges, so the dashboard opens on ${startRange(dashboard)} days.`
    );
  }
  return warnings;
};

export const dashboardWarnings = (config: SanitizedConfig, options: AdminKitOptions): string[] => {
  const { dashboard } = options;
  if (!dashboard) {
    return [];
  }
  return [
    ...layoutWarnings(config, dashboard),
    ...bandWarnings(dashboard),
    ...nameWarnings(config, options),
    ...timestampWarnings(config, dashboard),
    ...rangeWarnings(dashboard),
  ];
};
