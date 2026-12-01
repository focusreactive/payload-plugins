import type { PayloadRequest, SanitizedPermissions, Where, WidgetServerProps } from "payload";

import { findAsViewer, listWhere } from "../data.js";
import { kitOptions } from "../options.js";
import { WidgetFrame } from "../ui/WidgetFrame.js";
import { failedFrame, Rows, When } from "./parts.js";
import { isReadable, readableTargets, type Target } from "./readable.js";
import {
  adminHref,
  canRead,
  collectionConfig,
  documentHref,
  documentTitle,
  globalName,
  translate,
  visibleCollections,
} from "./shared.js";

const DEFAULT_LIMIT = 8;
// Some events point at documents the viewer cannot read; read extra so the list still fills.
const AUDIT_OVERREAD = 3;

export type RecentItem = { key: string; title: string; href: string; when: Date; who?: string };

type Scope = {
  permissions: SanitizedPermissions | undefined;
  collections: string[] | undefined;
  limit: number;
};

type AuditEvent = {
  id: string | number;
  occurredAt: string;
  actor?: { label?: string | null } | null;
  target?: {
    kind?: string | null;
    slug?: string | null;
    docId?: string | null;
    label?: string | null;
  } | null;
};

const auditTarget = (event: AuditEvent): Target | undefined => {
  const { kind, slug, docId } = event.target ?? {};
  if (kind === "global" && slug) {
    return { global: slug };
  }
  return kind === "collection" && slug && docId ? { collection: slug, id: docId } : undefined;
};

const fromAudit = async (
  req: PayloadRequest,
  auditSlug: string,
  { permissions, collections, limit }: Scope
): Promise<RecentItem[]> => {
  const where: Where = {
    and: [
      { "target.kind": { in: ["collection", "global"] } },
      ...(collections ? [{ "target.slug": { in: collections } }] : []),
    ],
  };
  const { docs } = await findAsViewer(req, {
    collection: auditSlug,
    where,
    sort: "-occurredAt",
    limit: limit * AUDIT_OVERREAD,
    depth: 0,
  });
  const events = (docs as AuditEvent[]).flatMap((event) => {
    const target = auditTarget(event);
    return target ? [{ event, target }] : [];
  });
  const readable = await readableTargets(
    req,
    permissions,
    events.map(({ target }) => target)
  );
  return events
    .filter(({ target }) => isReadable(readable, target))
    .slice(0, limit)
    .map(({ event, target }) => ({
      key: String(event.id),
      when: new Date(event.occurredAt),
      who: event.actor?.label ?? undefined,
      ...("global" in target
        ? {
            title: globalName(req, target.global),
            href: adminHref(req, `/globals/${target.global}`),
          }
        : {
            title: event.target?.label || target.id,
            href: documentHref(req, target.collection, target.id),
          }),
    }));
};

const fromUpdatedAt = async (
  req: PayloadRequest,
  { permissions, collections, limit }: Scope
): Promise<RecentItem[]> => {
  const slugs =
    collections ??
    visibleCollections(req)
      .filter(({ timestamps }) => timestamps !== false)
      .map(({ slug }) => slug);
  const results = await Promise.all(
    slugs
      .filter((slug) => collectionConfig(req, slug) && canRead(permissions, slug))
      .map(async (collection) => {
        const { docs } = await findAsViewer(req, {
          collection,
          where: await listWhere(req, collection),
          sort: "-updatedAt",
          limit,
          draft: true,
          depth: 0,
        });
        return (docs as Record<string, unknown>[]).map((doc) => ({
          key: `${collection}:${String(doc.id)}`,
          title: documentTitle(req, collection, doc),
          href: documentHref(req, collection, doc.id as string | number),
          when: new Date(doc.updatedAt as string),
        }));
      })
  );
  return results
    .flat()
    .sort((a, b) => b.when.getTime() - a.when.getTime())
    .slice(0, limit);
};

export const loadRecent = (
  req: PayloadRequest,
  permissions: SanitizedPermissions | undefined
): Promise<RecentItem[]> => {
  const { collections, limit = DEFAULT_LIMIT } =
    kitOptions(req.payload.config).dashboard?.recent ?? {};
  const scope = { permissions, collections, limit };
  const auditSlug = (req.payload.config.custom?.auditLog as { slug?: unknown } | undefined)?.slug;
  return typeof auditSlug === "string" &&
    collectionConfig(req, auditSlug) &&
    canRead(permissions, auditSlug)
    ? fromAudit(req, auditSlug, scope)
    : fromUpdatedAt(req, scope);
};

export const RecentActivityWidget = async ({ req, permissions }: WidgetServerProps) => {
  const t = translate(req);
  const now = new Date();
  let items: RecentItem[];
  try {
    items = await loadRecent(req, permissions);
  } catch (error) {
    return failedFrame(req, t("recentTitle"), error);
  }
  return (
    <WidgetFrame empty={t("recentEmpty")} title={t("recentTitle")}>
      {items.length > 0 ? (
        <Rows
          rows={items.map((item) => ({
            key: item.key,
            href: item.href,
            title: item.title,
            meta: (
              <When
                date={item.when}
                now={now}
                req={req}
                text={item.who ? (when) => t("recentBy", { who: item.who, when }) : undefined}
              />
            ),
          }))}
        />
      ) : null}
    </WidgetFrame>
  );
};
