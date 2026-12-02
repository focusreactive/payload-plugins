import { getTranslation } from "@payloadcms/translations";
import type {
  LabelFunction,
  PayloadRequest,
  SanitizedCollectionConfig,
  SanitizedPermissions,
  StaticLabel,
  Where,
} from "payload";
import { combineWhereConstraints, formatAdminURL } from "payload/shared";

import { NAMESPACE } from "../constants.js";
import type { DashboardKey } from "./translations.js";

export const translate =
  (req: PayloadRequest) =>
  (key: DashboardKey, vars?: Record<string, unknown>): string =>
    req.i18n.t(`${NAMESPACE}:${key}` as never, vars as never);

export const labelText = (
  req: PayloadRequest,
  label: StaticLabel | LabelFunction | undefined,
  fallback: string
): string => (label === undefined ? fallback : getTranslation(label as string, req.i18n));

export const adminHref = (req: PayloadRequest, path: `/${string}`) =>
  formatAdminURL({ adminRoute: req.payload.config.routes.admin, path });

export const documentHref = (req: PayloadRequest, collection: string, id: string | number) =>
  adminHref(req, `/collections/${collection}/${encodeURIComponent(String(id))}`);

const queryPairs = (value: unknown, prefix: string): string[] => {
  if (value === null || value === undefined) {
    return [];
  }
  if (typeof value === "object") {
    return Object.entries(value).flatMap(([key, item]) => queryPairs(item, `${prefix}[${key}]`));
  }
  return [`${encodeURIComponent(prefix)}=${encodeURIComponent(String(value))}`];
};

export const listHref = (req: PayloadRequest, collection: string, where?: Where) => {
  const base = adminHref(req, `/collections/${collection}`);
  const query = where ? queryPairs(where, "where") : [];
  return query.length > 0 ? `${base}?${query.join("&")}` : base;
};

export const allOf = (...wheres: (Where | undefined)[]): Where | undefined => {
  const present = wheres.filter((where): where is Where => where !== undefined);
  return present.length > 1 ? combineWhereConstraints(present) : present[0];
};

export const between = (field: string, from: Date, to?: Date): Where => ({
  [field]: {
    greater_than_equal: from.toISOString(),
    ...(to ? { less_than: to.toISOString() } : {}),
  },
});

export const collectionConfig = (
  req: PayloadRequest,
  slug: string
): SanitizedCollectionConfig | undefined => req.payload.collections[slug]?.config;

export const hasDrafts = (req: PayloadRequest, slug: string) =>
  Boolean(collectionConfig(req, slug)?.versions?.drafts);

export const collectionName = (
  req: PayloadRequest,
  slug: string,
  form: "singular" | "plural" = "plural"
) => labelText(req, collectionConfig(req, slug)?.labels?.[form], slug);

export const globalName = (req: PayloadRequest, slug: string) =>
  labelText(req, req.payload.config.globals.find((global) => global.slug === slug)?.label, slug);

export const documentTitle = (
  req: PayloadRequest,
  collection: string,
  doc: Record<string, unknown>
): string => {
  const field = collectionConfig(req, collection)?.admin?.useAsTitle;
  const value = field ? doc[field] : undefined;
  return typeof value === "string" && value.trim() !== "" ? value : String(doc.id);
};

export const canRead = (permissions: SanitizedPermissions | undefined, collection: string) =>
  Boolean(permissions?.collections?.[collection]?.read);

export const visibleCollections = (req: PayloadRequest): SanitizedCollectionConfig[] =>
  req.payload.config.collections.filter(({ admin }) => {
    const hidden = admin?.hidden;
    return typeof hidden === "function" ? !hidden({ user: req.user as never }) : hidden !== true;
  });

export const readableCollections = (
  req: PayloadRequest,
  permissions: SanitizedPermissions | undefined,
  configured?: string[]
): string[] =>
  (configured ?? visibleCollections(req).map(({ slug }) => slug)).filter((slug) => {
    const config = collectionConfig(req, slug);
    return config !== undefined && config.timestamps !== false && canRead(permissions, slug);
  });
