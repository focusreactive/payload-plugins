import { getTranslation, type I18nClient } from "@payloadcms/translations";
import {
  type Endpoint,
  getAccessResults,
  type Payload,
  type SanitizedPermissions,
  type TypedUser,
} from "payload";
import { PREFERENCE_KEYS } from "payload/shared";

import { SETTINGS_PATH, widgetSlug } from "../constants.js";
import { visibleLayout } from "../dashboard/config.js";
import { refusal } from "../dashboard/context.js";
import {
  defaultWidth,
  type LayoutValue,
  newDefaults,
  type SettingsState,
  type SettingsWidget,
} from "../dashboard/layout.js";
import { viewerRoles } from "../roles.js";
import type { AdminKitOptions, DashboardOptions, LayoutItem, LayoutPref } from "../types.js";

type Viewer = {
  payload: Payload;
  user: TypedUser;
  i18n: I18nClient;
  permissions: SanitizedPermissions;
  options: AdminKitOptions;
};

export const readLayout = async (
  payload: Payload,
  user: TypedUser
): Promise<LayoutValue | undefined> => {
  const { docs } = await payload.find({
    collection: "payload-preferences",
    depth: 0,
    limit: 1,
    pagination: false,
    where: {
      and: [
        { key: { equals: PREFERENCE_KEYS.DASHBOARD_LAYOUT } },
        { "user.relationTo": { equals: user.collection } },
        { "user.value": { equals: user.id } },
      ],
    },
  });
  const value = docs[0]?.value;
  return value && typeof value === "object" ? (value as LayoutValue) : undefined;
};

const itemSlug = (item: LayoutItem) =>
  "payloadWidget" in item ? item.payloadWidget : widgetSlug(item.widget);

const itemKey = (item: LayoutItem) => ("payloadWidget" in item ? item.payloadWidget : item.widget);

const catalogState = (
  dashboard: DashboardOptions,
  { payload, user, i18n, permissions, options }: Viewer
) => {
  const roles = viewerRoles(options, user);
  const registered = payload.config.admin.dashboard?.widgets ?? [];
  const sizes = (slug: string) => {
    const widget = registered.find((entry) => entry.slug === slug);
    return { minWidth: widget?.minWidth ?? "x-small", maxWidth: widget?.maxWidth ?? "full" };
  };
  const text = (label: unknown, fallback: string) =>
    typeof label === "string" || (typeof label === "object" && label !== null)
      ? (getTranslation(label as Record<string, string>, i18n) as string)
      : fallback;

  const roleItems = visibleLayout(dashboard, { options, roles, permissions });
  const roleWidth = new Map(roleItems.map((item) => [itemSlug(item), item.width]));

  const catalog = Object.entries(dashboard.widgets)
    .filter(([, spec]) => !refusal(spec, { options, roles, permissions }))
    .map(([key, spec]): SettingsWidget => {
      const slug = widgetSlug(key);
      return {
        key,
        slug,
        label: text(spec.label, key),
        ...(spec.description === undefined ? {} : { description: text(spec.description, "") }),
        defaultWidth: roleWidth.get(slug) ?? defaultWidth(spec),
        ...sizes(slug),
      };
    });
  const payloadWidgets = roleItems
    .filter((item) => "payloadWidget" in item)
    .filter(
      (item, index, all) => all.findIndex((other) => itemSlug(other) === itemSlug(item)) === index
    )
    .map((item): SettingsWidget => {
      const slug = itemSlug(item);
      const widget = registered.find((entry) => entry.slug === slug);
      return {
        key: slug,
        slug,
        label: text(widget?.label, slug),
        defaultWidth: item.width,
        ...sizes(slug),
      };
    });

  const roleLayout = roleItems.map(
    (item, index): LayoutPref => ({
      id: `${itemSlug(item)}-${index}`,
      width: item.width,
      ...sizes(itemSlug(item)),
      ...("payloadWidget" in item && item.data ? { data: item.data } : {}),
    })
  );
  return {
    widgets: [...catalog, ...payloadWidgets],
    roleLayout,
    roleDefaults: [...new Set(roleItems.map(itemKey))],
  };
};

export const dashboardState = async (viewer: Viewer): Promise<SettingsState | undefined> => {
  const { dashboard } = viewer.options;
  if (!dashboard) {
    return undefined;
  }
  const { widgets, roleLayout, roleDefaults } = catalogState(dashboard, viewer);
  const saved = await readLayout(viewer.payload, viewer.user);
  const layouts = Array.isArray(saved?.layouts) ? saved.layouts : undefined;
  const slugs = new Map(widgets.map((widget) => [widget.key, widget.slug]));

  return {
    widgets,
    layout: layouts ?? roleLayout,
    roleDefaults,
    newDefaults: newDefaults({
      saved,
      roleDefaults,
      slugFor: (key) => slugs.get(key) ?? widgetSlug(key),
    }),
    saved: layouts !== undefined,
    recorded: saved?.adminKit?.defaults ?? [],
  };
};

export const settingsEndpoint = (options: AdminKitOptions): Endpoint & { method: "get" } => ({
  path: SETTINGS_PATH,
  method: "get",
  handler: async (req) => {
    const { user } = req;
    if (!user || user.collection !== req.payload.config.admin.user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    const state = await dashboardState({
      payload: req.payload,
      user,
      i18n: req.i18n,
      permissions: await getAccessResults({ req }),
      options,
    });
    return state ? Response.json(state) : Response.json({ error: "No dashboard" }, { status: 404 });
  },
});
