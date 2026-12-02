import { getTranslation } from "@payloadcms/translations";
import type {
  LabelFunction,
  PayloadRequest,
  SanitizedCollectionConfig,
  SanitizedPermissions,
  StaticLabel,
} from "payload";
import { formatAdminURL } from "payload/shared";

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

export const collectionConfig = (
  req: PayloadRequest,
  slug: string
): SanitizedCollectionConfig | undefined => req.payload.collections[slug]?.config;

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

export const canCreate = (permissions: SanitizedPermissions | undefined, collection: string) =>
  Boolean(permissions?.collections?.[collection]?.create);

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

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

export const formatRelative = (date: Date, now: Date, locale: string): string => {
  const seconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const unit = UNITS.find(([, size]) => Math.abs(seconds) >= size);
  return unit ? format.format(Math.round(seconds / unit[1]), unit[0]) : format.format(0, "minute");
};

export const formatDateTime = (date: Date, locale: string): string =>
  new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
