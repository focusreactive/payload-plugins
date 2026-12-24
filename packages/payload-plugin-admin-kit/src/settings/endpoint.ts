import { caller, GuardError, type PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import { getTranslation } from "@payloadcms/translations";
import {
  getAccessResults,
  NotFound,
  type PayloadRequest,
  type SanitizedPermissions,
  type TypedUser,
  type Where,
} from "payload";
import { PREFERENCE_KEYS } from "payload/shared";

import { widgetSlug } from "../constants";
import { visibleLayout } from "../dashboard/config";
import { refusal } from "../dashboard/context";
import {
  defaultWidth,
  type LayoutValue,
  newDefaults,
  recordedDefaults,
  type SettingsState,
  type SettingsWidget,
  storedLayout,
  toggleWidget,
} from "../dashboard/layout";
import { viewerRoles } from "../roles";
import type { AdminKitOptions, DashboardOptions, LayoutItem, LayoutPref } from "../types";

type DashboardKitOptions = AdminKitOptions & { dashboard: DashboardOptions };

type Viewer = {
  req: PayloadRequest;
  user: TypedUser;
  permissions: SanitizedPermissions;
  options: DashboardKitOptions;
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

const layoutRows = async (req: PayloadRequest, user: TypedUser) => {
  const { docs } = await caller(req).find({
    collection: PREFERENCES,
    depth: 0,
    pagination: false,
    sort: LAYOUT_ORDER,
    where: layoutWhere(user),
  });
  return docs;
};

const readLayout = async (
  req: PayloadRequest,
  user: TypedUser
): Promise<LayoutValue | undefined> => {
  const [newest] = await layoutRows(req, user);
  const value = newest?.value;
  return value && typeof value === "object" ? (value as LayoutValue) : undefined;
};

const itemSlug = (item: LayoutItem) =>
  "payloadWidget" in item ? item.payloadWidget : widgetSlug(item.widget);

const itemKey = (item: LayoutItem) => ("payloadWidget" in item ? item.payloadWidget : item.widget);

const catalogState = ({ req, user, permissions, options }: Viewer) => {
  const { dashboard } = options;
  const roles = viewerRoles(options, user);
  const registered = req.payload.config.admin.dashboard?.widgets ?? [];
  const sizes = (slug: string) => {
    const widget = registered.find((entry) => entry.slug === slug);
    return { minWidth: widget?.minWidth ?? "x-small", maxWidth: widget?.maxWidth ?? "full" };
  };
  const text = (label: unknown, fallback: string) =>
    typeof label === "string" || (typeof label === "object" && label !== null)
      ? getTranslation(label as Record<string, string>, req.i18n)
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

  const roleLayout = roleItems.map((item, index): LayoutPref => ({
    id: `${itemSlug(item)}-${index}`,
    width: item.width,
    ...sizes(itemSlug(item)),
    ...("payloadWidget" in item && item.data ? { data: item.data } : {}),
  }));
  return {
    widgets: [...catalog, ...payloadWidgets],
    roleLayout,
    roleDefaults: [...new Set(roleItems.map(itemKey))],
  };
};

export const dashboardState = async (viewer: Viewer): Promise<SettingsState> => {
  const { widgets, roleLayout, roleDefaults } = catalogState(viewer);
  const saved = await readLayout(viewer.req, viewer.user);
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

const deleteRow = async (req: PayloadRequest, id: string | number) => {
  try {
    await caller(req).delete({ collection: PREFERENCES, id });
  } catch (error) {
    // Another tab saving at the same time has already removed this duplicate.
    if (!(error instanceof NotFound)) {
      throw error;
    }
  }
};

const writeLayout = async (req: PayloadRequest, user: TypedUser, value: LayoutValue) => {
  const viewer = caller(req);
  let rows = await layoutRows(req, user);
  const created =
    rows.length === 0
      ? await viewer.create({
          collection: PREFERENCES,
          data: {
            key: PREFERENCE_KEYS.DASHBOARD_LAYOUT,
            user: { relationTo: user.collection, value: user.id },
            value,
          } as never,
        })
      : undefined;
  if (created) {
    rows = await layoutRows(req, user);
  }

  // Two first writes can both create; every writer keeps the first row in LAYOUT_ORDER, so they agree on one.
  const [survivor, ...extra] = rows;
  if (survivor && survivor.id !== created?.id) {
    await viewer.update({ collection: PREFERENCES, id: survivor.id, data: { value } });
  }
  for (const { id } of extra) {
    await deleteRow(req, id);
  }
};

export const parseIntent = (body: unknown): LayoutIntent => {
  const { intent, widget } = (body ?? {}) as Record<string, unknown>;
  if (intent === "reset") {
    return { intent };
  }
  if ((intent === "show" || intent === "hide") && typeof widget === "string") {
    return { intent, widget };
  }
  throw new GuardError(400, "Expected a show, hide or reset intent");
};

const nextLayout = (state: SettingsState, intent: LayoutIntent): LayoutValue => {
  if (intent.intent === "reset") {
    return { layouts: null, adminKit: { defaults: state.roleDefaults } };
  }
  const widget = state.widgets.find((entry) => entry.key === intent.widget);
  if (!widget) {
    throw new GuardError(400, "Unknown widget");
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

const viewerOf = async (
  { req, principal }: Pick<PanelHandlerArgs<unknown>, "req" | "principal">,
  options: DashboardKitOptions
): Promise<Viewer> => ({
  req,
  user: principal.user,
  permissions: await getAccessResults({ req }),
  options,
});

export const readSettings =
  (options: DashboardKitOptions) => async (args: PanelHandlerArgs<unknown>) =>
    dashboardState(await viewerOf(args, options));

export const writeSettings =
  (options: DashboardKitOptions) => async (args: PanelHandlerArgs<LayoutIntent>) => {
    const viewer = await viewerOf(args, options);
    const value = nextLayout(await dashboardState(viewer), args.input);
    await writeLayout(viewer.req, viewer.user, value);
    return dashboardState(viewer);
  };
