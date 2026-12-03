import { getTranslation, type I18nClient } from "@payloadcms/translations";
import {
  type Endpoint,
  getAccessResults,
  type Payload,
  type PayloadRequest,
  type SanitizedPermissions,
  type TypedUser,
  type Where,
} from "payload";
import { PREFERENCE_KEYS } from "payload/shared";

import { SETTINGS_PATH, widgetSlug } from "../constants.js";
import { visibleLayout } from "../dashboard/config.js";
import { refusal } from "../dashboard/context.js";
import {
  defaultWidth,
  type LayoutValue,
  newDefaults,
  recordedDefaults,
  type SettingsState,
  type SettingsWidget,
  storedLayout,
  toggleWidget,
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

export type LayoutIntent =
  | { intent: "show"; widget: string }
  | { intent: "hide"; widget: string }
  | { intent: "reset" };

const PREFERENCES = "payload-preferences";

const layoutWhere = (user: TypedUser): Where => ({
  and: [
    { key: { equals: PREFERENCE_KEYS.DASHBOARD_LAYOUT } },
    { "user.relationTo": { equals: user.collection } },
    { "user.value": { equals: user.id } },
  ],
});

// Payload's dashboard reads the newest row (Drizzle's -createdAt; on a tie, the first inserted).
const LAYOUT_ORDER = ["-createdAt", "id"];

const readLayout = async (payload: Payload, user: TypedUser): Promise<LayoutValue | undefined> => {
  const { docs } = await payload.find({
    collection: PREFERENCES,
    depth: 0,
    limit: 1,
    pagination: false,
    sort: LAYOUT_ORDER,
    where: layoutWhere(user),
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
      ? getTranslation(label as Record<string, string>, i18n)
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
  const { layouts, defaults } = storedLayout(saved);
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
    recorded: defaults,
  };
};

const layoutRows = async (req: PayloadRequest, user: TypedUser) => {
  const { docs } = await req.payload.find({
    collection: PREFERENCES,
    depth: 0,
    pagination: false,
    sort: LAYOUT_ORDER,
    where: layoutWhere(user),
    overrideAccess: false,
    req,
  });
  return docs;
};

const writeLayout = async (req: PayloadRequest, user: TypedUser, value: LayoutValue) => {
  const { payload } = req;
  let rows = await layoutRows(req, user);
  const created =
    rows.length === 0
      ? await payload.create({
          collection: PREFERENCES,
          data: {
            key: PREFERENCE_KEYS.DASHBOARD_LAYOUT,
            user: { relationTo: user.collection, value: user.id },
            value,
          } as never,
          overrideAccess: false,
          req,
        })
      : undefined;
  if (created) {
    rows = await layoutRows(req, user);
  }

  // Two first writes can both create; every writer keeps the first row in LAYOUT_ORDER, so they agree on one.
  const [survivor, ...extra] = rows;
  if (survivor && survivor.id !== created?.id) {
    await payload.update({
      collection: PREFERENCES,
      id: survivor.id,
      data: { value },
      overrideAccess: false,
      req,
    });
  }
  if (extra.length > 0) {
    await payload.delete({
      collection: PREFERENCES,
      where: { and: [layoutWhere(user), { id: { in: extra.map((row) => row.id) } }] },
      overrideAccess: false,
      req,
    });
  }
};

const readBody = async (req: PayloadRequest): Promise<unknown> => {
  try {
    return await req.json?.();
  } catch {
    return undefined;
  }
};

const parseIntent = (body: unknown): LayoutIntent | undefined => {
  if (typeof body !== "object" || body === null) {
    return undefined;
  }
  const { intent, widget } = body as Record<string, unknown>;
  if (intent === "reset") {
    return { intent };
  }
  return (intent === "show" || intent === "hide") && typeof widget === "string"
    ? { intent, widget }
    : undefined;
};

const nextLayout = (state: SettingsState, intent: LayoutIntent): LayoutValue | undefined => {
  if (intent.intent === "reset") {
    return { layouts: null, adminKit: { defaults: state.roleDefaults } };
  }
  const widget = state.widgets.find((entry) => entry.key === intent.widget);
  if (!widget) {
    return undefined;
  }
  const slugs = new Map(state.widgets.map((entry) => [entry.key, entry.slug]));
  return {
    layouts: toggleWidget(state.layout, widget, {
      on: intent.intent === "show",
      roleSlugs: state.roleDefaults.map((key) => slugs.get(key) ?? key),
      now: Date.now(),
    }),
    adminKit: {
      defaults: recordedDefaults({
        recorded: state.recorded,
        roleDefaults: state.roleDefaults,
        newDefaults: state.newDefaults,
        toggled: widget.key,
      }),
    },
  };
};

const adminUser = (req: PayloadRequest) => {
  const { user } = req;
  return user && user.collection === req.payload.config.admin.user ? user : undefined;
};

const viewerOf = async (req: PayloadRequest, user: TypedUser, options: AdminKitOptions) => ({
  payload: req.payload,
  user,
  i18n: req.i18n,
  permissions: await getAccessResults({ req }),
  options,
});

const unauthorized = () => Response.json({ error: "Unauthorized" }, { status: 401 });
const noDashboard = () => Response.json({ error: "No dashboard" }, { status: 404 });

export const settingsEndpoints = (options: AdminKitOptions): Endpoint[] => [
  {
    path: SETTINGS_PATH,
    method: "get",
    handler: async (req) => {
      const user = adminUser(req);
      if (!user) {
        return unauthorized();
      }
      const state = await dashboardState(await viewerOf(req, user, options));
      return state ? Response.json(state) : noDashboard();
    },
  },
  {
    path: SETTINGS_PATH,
    method: "post",
    handler: async (req) => {
      const user = adminUser(req);
      if (!user) {
        return unauthorized();
      }
      const intent = parseIntent(await readBody(req));
      if (!intent) {
        return Response.json({ error: "Expected a show, hide or reset intent" }, { status: 400 });
      }
      const viewer = await viewerOf(req, user, options);
      const state = await dashboardState(viewer);
      if (!state) {
        return noDashboard();
      }
      const value = nextLayout(state, intent);
      if (!value) {
        return Response.json({ error: "Unknown widget" }, { status: 400 });
      }
      await writeLayout(req, user, value);
      return Response.json(await dashboardState(viewer));
    },
  },
];
