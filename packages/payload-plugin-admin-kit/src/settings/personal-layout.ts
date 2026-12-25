import { caller, GuardError } from "@focus-reactive/payload-plugin-guard";
import {
  NotFound,
  type PayloadRequest,
  type SanitizedPermissions,
  type TypedUser,
  type WidgetWidth,
} from "payload";
import { PREFERENCE_KEYS } from "payload/shared";

import { widgetSlug } from "../constants";
import { visibleLayout } from "../dashboard/config";
import { bandMembers, refusal } from "../dashboard/context";
import { labelText } from "../dashboard/shared";
import { viewerRoles } from "../roles";
import type { AdminKitOptions, DashboardOptions, LayoutItem, WidgetSpec } from "../types";

export type LayoutViewer = {
  req: PayloadRequest;
  user: TypedUser;
  permissions: SanitizedPermissions;
  options: AdminKitOptions & { dashboard: DashboardOptions };
};

export type LayoutIntent =
  | { intent: "show"; widget: string }
  | { intent: "hide"; widget: string }
  | { intent: "reset" };

export type PersonalWidget = {
  key: string;
  label: string;
  description?: string;
  items?: string[];
  on: boolean;
  isNew: boolean;
};

export type PersonalLayout = { widgets: PersonalWidget[]; customized: boolean };

type LayoutPref = {
  id: string;
  width: WidgetWidth;
  minWidth: WidgetWidth;
  maxWidth: WidgetWidth;
  data?: Record<string, unknown>;
};

type StoredLayout = { layouts?: LayoutPref[]; defaults: string[] };

type StoredValue = { layouts: LayoutPref[] | null; adminKit: { defaults: string[] } };

type CatalogWidget = Omit<PersonalWidget, "on" | "isNew"> &
  Omit<LayoutPref, "id" | "data"> & { slug: string };

type Catalog = {
  widgets: CatalogWidget[];
  roleLayout: LayoutPref[];
  roleDefaults: { key: string; slug: string }[];
};

const PREFERENCES = "payload-preferences";

// Payload's dashboard reads the newest row (Drizzle's -createdAt; on a tie, the first inserted).
const LAYOUT_ORDER = ["-createdAt", "id"];

const WIDTHS: WidgetWidth[] = ["x-small", "small", "medium", "large", "x-large", "full"];

const KIND_WIDTHS: Partial<Record<WidgetSpec["kind"], WidgetWidth>> = {
  metrics: "full",
  timeSeries: "large",
  heatmap: "large",
  photoCard: "large",
};

const defaultWidth = (spec: WidgetSpec): WidgetWidth => {
  const wanted = WIDTHS.indexOf(KIND_WIDTHS[spec.kind] ?? "small");
  const least = WIDTHS.indexOf(spec.minWidth ?? "x-small");
  const most = WIDTHS.indexOf((spec.kind === "custom" ? spec.maxWidth : undefined) ?? "full");
  return WIDTHS[Math.min(Math.max(wanted, least), most)] ?? "small";
};

const roleDefault = (item: LayoutItem) =>
  "payloadWidget" in item
    ? { key: item.payloadWidget, slug: item.payloadWidget }
    : { key: item.widget, slug: widgetSlug(item.widget) };

const uniqueByKey = <T extends { key: string }>(entries: T[]): T[] => [
  ...new Map(entries.map((entry) => [entry.key, entry])).values(),
];

const catalogOf = ({ req, user, permissions, options }: LayoutViewer): Catalog => {
  const { dashboard } = options;
  const sees = { options, permissions, roles: viewerRoles(options, user) };
  const roleItems = visibleLayout(dashboard, sees);
  const registered = req.payload.config.admin.dashboard?.widgets ?? [];
  const registration = (slug: string) => registered.find((entry) => entry.slug === slug);
  const limits = (slug: string) => {
    const { minWidth = "x-small", maxWidth = "full" } = registration(slug) ?? {};
    return { minWidth, maxWidth };
  };

  const kitWidgets = Object.entries(dashboard.widgets)
    .filter(([, spec]) => !refusal(spec, sees))
    .map(([key, spec]): CatalogWidget => ({
      key,
      slug: widgetSlug(key),
      label: labelText(req, spec.label, key),
      ...(spec.description === undefined
        ? {}
        : { description: labelText(req, spec.description, "") }),
      ...(spec.kind === "metrics"
        ? { items: bandMembers(spec, sees).map((member) => member.key) }
        : {}),
      width: defaultWidth(spec),
      ...limits(widgetSlug(key)),
    }));
  const payloadWidgets = roleItems
    .filter((item) => "payloadWidget" in item)
    .map(({ payloadWidget: slug, width }): CatalogWidget => ({
      key: slug,
      slug,
      label: labelText(req, registration(slug)?.label, slug),
      width,
      ...limits(slug),
    }));

  return {
    widgets: [...kitWidgets, ...uniqueByKey(payloadWidgets)],
    roleLayout: roleItems.map((item, index) => {
      const { slug } = roleDefault(item);
      return {
        id: `${slug}-${index}`,
        width: item.width,
        ...limits(slug),
        ...("payloadWidget" in item && item.data ? { data: item.data } : {}),
      };
    }),
    roleDefaults: uniqueByKey(roleItems.map(roleDefault)),
  };
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const parseStored = (value: unknown): StoredLayout => {
  const { layouts, adminKit } = isRecord(value) ? value : {};
  const defaults = isRecord(adminKit) ? adminKit.defaults : undefined;
  return {
    layouts: Array.isArray(layouts)
      ? layouts.filter((item): item is LayoutPref => isRecord(item) && typeof item.id === "string")
      : undefined,
    defaults:
      Array.isArray(defaults) && defaults.every((key) => typeof key === "string") ? defaults : [],
  };
};

const layoutRows = async ({ req, user }: LayoutViewer, limit = 0) => {
  const { docs } = await caller(req).find({
    collection: PREFERENCES,
    depth: 0,
    limit,
    pagination: false,
    sort: LAYOUT_ORDER,
    where: {
      and: [
        { key: { equals: PREFERENCE_KEYS.DASHBOARD_LAYOUT } },
        { "user.relationTo": { equals: user.collection } },
        { "user.value": { equals: user.id } },
      ],
    },
  });
  return docs;
};

const readStored = async (viewer: LayoutViewer): Promise<StoredLayout> => {
  const [newest] = await layoutRows(viewer, 1);
  return parseStored(newest?.value);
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

const writeStored = async (viewer: LayoutViewer, value: StoredValue) => {
  const { req, user } = viewer;
  let rows = await layoutRows(viewer);
  const created =
    rows.length === 0
      ? await caller(req).create({
          collection: PREFERENCES,
          data: {
            key: PREFERENCE_KEYS.DASHBOARD_LAYOUT,
            user: { relationTo: user.collection, value: user.id },
            value,
          } as never,
        })
      : undefined;
  if (created) {
    rows = await layoutRows(viewer);
  }

  // Two first writes can both create; every writer keeps the first row in LAYOUT_ORDER, so they agree on one.
  const [survivor, ...extra] = rows;
  if (survivor && survivor.id !== created?.id) {
    await caller(req).update({ collection: PREFERENCES, id: survivor.id, data: { value } });
  }
  for (const { id } of extra) {
    await deleteRow(req, id);
  }
};

const slugOfId = (id: string): string => id.slice(0, id.lastIndexOf("-"));

const slugsIn = (layout: LayoutPref[]) => new Set(layout.map(({ id }) => slugOfId(id)));

const newDefaults = ({ roleDefaults }: Catalog, { layouts, defaults }: StoredLayout) => {
  if (!layouts) {
    return new Set<string>();
  }
  const shown = slugsIn(layouts);
  return new Set(
    roleDefaults
      .filter(({ key, slug }) => !(defaults.includes(key) || shown.has(slug)))
      .map(({ key }) => key)
  );
};

const placesOf = (layout: LayoutPref[]): string[] => {
  const seen = new Map<string, number>();
  return layout.map(({ id }) => {
    const slug = slugOfId(id);
    const occurrence = (seen.get(slug) ?? 0) + 1;
    seen.set(slug, occurrence);
    return `${slug}#${occurrence}`;
  });
};

const withWidget = (
  layout: LayoutPref[],
  { slug, width, minWidth, maxWidth }: CatalogWidget,
  roleLayout: LayoutPref[]
): LayoutPref[] => {
  if (slugsIn(layout).has(slug)) {
    return layout;
  }

  const now = Date.now();
  const inRole = roleLayout.flatMap((item, position) =>
    slugOfId(item.id) === slug ? [{ item, position }] : []
  );
  if (inRole.length === 0) {
    return [...layout, { id: `${slug}-${now}`, width, minWidth, maxWidth }];
  }

  const rolePlaces = placesOf(roleLayout);
  return inRole.reduce((restored, { item, position }, index) => {
    const before = new Set(rolePlaces.slice(0, position));
    const after = placesOf(restored).reduce(
      (last, place, at) => (before.has(place) ? at + 1 : last),
      0
    );
    const added = { ...item, id: `${slug}-${now + index}` };
    return [...restored.slice(0, after), added, ...restored.slice(after)];
  }, layout);
};

const changed = (catalog: Catalog, stored: StoredLayout, intent: LayoutIntent): StoredValue => {
  const { widgets, roleLayout, roleDefaults } = catalog;
  const defaultKeys = roleDefaults.map(({ key }) => key);
  if (intent.intent === "reset") {
    return { layouts: null, adminKit: { defaults: defaultKeys } };
  }

  const widget = widgets.find(({ key }) => key === intent.widget);
  if (!widget) {
    throw new GuardError(400, "Unknown widget");
  }
  const layout = stored.layouts ?? roleLayout;
  const unseen = newDefaults(catalog, stored);
  const seen = defaultKeys.filter((key) => !unseen.has(key));
  return {
    layouts:
      intent.intent === "show"
        ? withWidget(layout, widget, roleLayout)
        : layout.filter(({ id }) => slugOfId(id) !== widget.slug),
    adminKit: { defaults: [...new Set([...stored.defaults, ...seen, widget.key])] },
  };
};

const summaryOf = (catalog: Catalog, stored: StoredLayout): PersonalLayout => {
  const shown = slugsIn(stored.layouts ?? catalog.roleLayout);
  const unseen = newDefaults(catalog, stored);
  return {
    widgets: catalog.widgets.map(({ key, slug, label, description, items }) => ({
      key,
      label,
      description,
      items,
      on: shown.has(slug),
      isNew: unseen.has(key),
    })),
    customized: stored.layouts !== undefined,
  };
};

export const personalLayout = async (viewer: LayoutViewer): Promise<PersonalLayout> =>
  summaryOf(catalogOf(viewer), await readStored(viewer));

export const changePersonalLayout = async (
  viewer: LayoutViewer,
  intent: LayoutIntent
): Promise<PersonalLayout> => {
  const catalog = catalogOf(viewer);
  await writeStored(viewer, changed(catalog, await readStored(viewer), intent));
  return summaryOf(catalog, await readStored(viewer));
};
