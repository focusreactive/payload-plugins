import type { SanitizedPermissions, Where } from "payload";

import { findAsViewer } from "../../data";
import type { Range, RecentSpec, RowsModel, WidgetState } from "../../types";
import { type KindContext, ready, settle, specLabel } from "../context";
import {
  BATCH,
  collectBatches,
  isReadable,
  readableTargets,
  targetKey,
  targetLink,
  type Target,
} from "../readable";
import {
  canRead,
  collectionConfig,
  collectionName,
  documentHref,
  documentTitle,
  readableCollections,
  translate,
} from "../shared";

const DEFAULT_LIMIT = 8;

export type RecentItem = {
  key: string;
  title: string;
  href: string;
  when: Date;
  who?: string;
  collection?: string;
};

type Scope = {
  permissions: SanitizedPermissions | undefined;
  collections: string[];
  limit: number;
  since?: Date;
  draft?: boolean;
};

type AuditEvent = {
  id: string | number;
  occurredAt: string;
  actor?: { label?: string | null } | null;
  target?: {
    kind?: string | null;
    slug?: string | null;
    docId?: string | null;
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
  { req, lists }: Pick<KindContext, "req" | "lists">,
  auditSlug: string,
  { permissions, collections, limit, since, draft }: Scope
): Promise<RecentItem[]> => {
  const where: Where = {
    and: [
      { "target.kind": { in: ["collection", "global"] } },
      ...(collections.length > 0 ? [{ "target.slug": { in: collections } }] : []),
      ...(since ? [{ occurredAt: { greater_than_equal: since.toISOString() } }] : []),
    ],
  };
  const rowsById = async (collection: string, ids: string[]) => {
    const list = lists.open({ collection, where: { id: { in: ids } }, draft });
    return (await list.rows({ limit: ids.length, depth: 0 })).docs;
  };

  const seen = new Set<string>();
  const { rows } = await collectBatches({
    want: limit,
    fetch: async (page) => {
      const { docs } = await findAsViewer(req, {
        collection: auditSlug,
        where,
        sort: ["-occurredAt", "-id"],
        limit: BATCH,
        page,
        depth: 0,
      });
      return docs as AuditEvent[];
    },
    keep: async (events) => {
      const targeted = events.flatMap((event) => {
        const target = auditTarget(event);
        return target ? [{ event, target }] : [];
      });
      const readable = await readableTargets(
        { req, permissions, rowsById },
        targeted.map(({ target }) => target)
      );
      return targeted
        .filter(({ target }) => isReadable(readable, target))
        .filter(({ target }) => {
          const key = targetKey(target);
          const isNewest = !seen.has(key);
          seen.add(key);
          return isNewest;
        })
        .map(({ event, target }) => ({
          key: String(event.id),
          when: new Date(event.occurredAt),
          who: event.actor?.label ?? undefined,
          ...("collection" in target ? { collection: target.collection } : {}),
          ...targetLink(req, readable, target),
        }));
    },
  });
  return rows.slice(0, limit);
};

const fromUpdatedAt = async (
  { req, lists }: Pick<KindContext, "req" | "lists">,
  { permissions, collections, limit, since, draft }: Scope
): Promise<RecentItem[]> => {
  const results = await Promise.all(
    readableCollections(req, permissions, collections).map(async (collection) => {
      const { docs } = await lists
        .open({
          collection,
          where: since ? { updatedAt: { greater_than_equal: since.toISOString() } } : undefined,
          draft,
        })
        .rows({ sort: "-updatedAt", limit, depth: 0 });
      return docs.map((doc) => ({
        key: `${collection}:${String(doc.id)}`,
        title: documentTitle(req, collection, doc),
        href: documentHref(req, collection, doc.id as string | number),
        when: new Date(doc.updatedAt as string),
        collection,
      }));
    })
  );
  return results
    .flat()
    .sort((a, b) => b.when.getTime() - a.when.getTime())
    .slice(0, limit);
};

export const recentItems = (
  ctx: Pick<KindContext, "req" | "permissions" | "lists"> & { range?: Range },
  spec: RecentSpec
): Promise<RecentItem[]> => {
  const { req, permissions, range } = ctx;
  const scope = {
    permissions,
    collections: spec.collections,
    limit: spec.limit ?? DEFAULT_LIMIT,
    since: spec.range ? range?.from : undefined,
    draft: spec.draft,
  };
  const auditSlug = (req.payload.config.custom?.auditLog as { slug?: unknown } | undefined)?.slug;
  return typeof auditSlug === "string" &&
    collectionConfig(req, auditSlug) &&
    canRead(permissions, auditSlug)
    ? fromAudit(ctx, auditSlug, scope)
    : fromUpdatedAt(ctx, scope);
};

export const loadRecent = (ctx: KindContext, spec: RecentSpec): Promise<WidgetState<RowsModel>> =>
  settle(ctx, { label: specLabel(ctx.req, spec, ctx.key) }, async () => {
    const items = await recentItems(ctx, spec);
    if (items.length === 0) {
      return { state: "empty" };
    }
    const t = translate(ctx.req);
    return ready({
      rows: items.map((item) => {
        const source = item.collection ? collectionName(ctx.req, item.collection) : undefined;
        const meta = item.who ? t("recentBy", { who: item.who, where: source ?? "" }) : source;
        return {
          id: item.key,
          title: item.title,
          href: item.href,
          ...(meta ? { meta } : {}),
          aside: { kind: "date" as const, date: item.when.toISOString() },
        };
      }),
    });
  });
