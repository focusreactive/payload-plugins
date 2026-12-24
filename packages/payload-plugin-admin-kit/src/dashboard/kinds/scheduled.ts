import { project } from "@focus-reactive/payload-plugin-guard";
import {
  getAccessResults,
  type PayloadRequest,
  type SanitizedPermissions,
  type Where,
} from "payload";

import { kitSystem } from "../../capabilities";
import { findAsViewer } from "../../data";
import type { RowsModel, ScheduledSpec, WidgetState } from "../../types";
import { type KindContext, ready, settle, specLabel } from "../context";
import {
  BATCH,
  canPublishTarget,
  collectBatches,
  isReadable,
  readableTargets,
  targetLink,
  type Target,
} from "../readable";
import { translate } from "../shared";

const SHOWN = 50;

type Job = {
  id: string | number;
  waitUntil?: string | null;
  input?: {
    type?: "publish" | "unpublish" | null;
    doc?: { relationTo: string; value: unknown } | null;
    global?: string | null;
  } | null;
};

export type ScheduledItem = {
  key: string;
  title: string;
  href: string;
  when: Date;
  type: "publish" | "unpublish";
};

export type ScheduledScope = Pick<ScheduledSpec, "collections" | "globals" | "queue">;

const targetOf = (job: Job): Target | undefined => {
  const { doc, global } = job.input ?? {};
  if (doc) {
    const value = doc.value as { id?: unknown } | string | number;
    const id = typeof value === "object" && value !== null ? value.id : value;
    return id === undefined || id === null
      ? undefined
      : { collection: doc.relationTo, id: String(id) };
  }
  return global ? { global } : undefined;
};

const inScope = (target: Target, { collections, globals }: ScheduledScope) =>
  "global" in target
    ? !globals || globals.includes(target.global)
    : !collections || collections.includes(target.collection);

export const scheduledTargets = async (
  req: PayloadRequest,
  spec: ScheduledScope = {},
  { permissions, now = new Date() }: { permissions?: SanitizedPermissions; now?: Date } = {}
): Promise<{ items: ScheduledItem[]; incomplete: boolean }> => {
  const access = permissions ?? (await getAccessResults({ req }));
  const where: Where = {
    and: [
      { taskSlug: { equals: "schedulePublish" } },
      { waitUntil: { greater_than: now.toISOString() } },
      { completedAt: { exists: false } },
      { hasError: { not_equals: true } },
      ...(spec.queue ? [{ queue: { equals: spec.queue } }] : []),
    ],
  };
  const jobs = kitSystem(
    req,
    "read the publish jobs no user may read; keep() drops every job whose document the viewer may not read or publish"
  );
  const latestById = async (collection: string, ids: string[]) => {
    const { docs } = await findAsViewer(req, {
      collection,
      where: { id: { in: ids } },
      limit: ids.length,
      pagination: false,
      draft: true,
      depth: 0,
    });
    return docs as Record<string, unknown>[];
  };

  const { rows, exhausted } = await collectBatches({
    want: SHOWN + 1,
    fetch: async (page) => {
      const { docs } = await jobs.find({
        collection: "payload-jobs",
        where,
        sort: ["waitUntil", "id"],
        limit: BATCH,
        page,
        select: { waitUntil: true, input: true },
      });
      return project(docs, (found) => found as unknown as Job[]);
    },
    keep: async (found) => {
      const scheduled = found.flatMap((job) => {
        const target = targetOf(job);
        return target && job.waitUntil && inScope(target, spec)
          ? [{ job, target, when: new Date(job.waitUntil) }]
          : [];
      });
      const readable = await readableTargets(
        { req, permissions: access, rowsById: latestById },
        scheduled.map(({ target }) => target)
      );
      const visible = scheduled.filter(({ target }) => isReadable(readable, target));
      const mayPublish = await Promise.all(
        visible.map(({ target }) => canPublishTarget(req, access, target))
      );
      return visible
        .filter((_, index) => mayPublish[index])
        .map(({ job, target, when }): ScheduledItem => ({
          key: String(job.id),
          when,
          type: job.input?.type === "unpublish" ? "unpublish" : "publish",
          ...targetLink(req, readable, target),
        }));
    },
  });
  return { items: rows.slice(0, SHOWN), incomplete: rows.length > SHOWN || !exhausted };
};

export const loadScheduled = (
  ctx: KindContext,
  spec: ScheduledSpec
): Promise<WidgetState<RowsModel>> =>
  settle(ctx, { label: specLabel(ctx.req, spec, ctx.key) }, async () => {
    const t = translate(ctx.req);
    const { items, incomplete } = await scheduledTargets(ctx.req, spec, {
      permissions: ctx.permissions,
    });
    if (items.length === 0) {
      return { state: "empty", ...(incomplete ? { message: t("scheduledIncomplete") } : {}) };
    }

    return ready({
      total: items.length,
      rows: items.map((item) => ({
        id: item.key,
        title: item.title,
        href: item.href,
        meta: t(item.type === "publish" ? "scheduledPublish" : "scheduledUnpublish"),
        aside: { kind: "dateTime" as const, date: item.when.toISOString() },
      })),
    });
  });
