import type { PayloadRequest, SanitizedPermissions, Where, WidgetServerProps } from "payload";

import { WidgetFrame } from "../ui/WidgetFrame.js";
import { failedFrame, Rows, When } from "./parts.js";
import {
  BATCH,
  canPublishTarget,
  collectBatches,
  isReadable,
  readableTargets,
  targetKey,
  targetLink,
  type Target,
} from "./readable.js";
import { documentTitle, translate } from "./shared.js";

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

export const loadScheduled = async (
  req: PayloadRequest,
  permissions: SanitizedPermissions | undefined,
  now = new Date()
): Promise<{ items: ScheduledItem[]; incomplete: boolean }> => {
  const where: Where = {
    and: [
      { taskSlug: { equals: "schedulePublish" } },
      { waitUntil: { greater_than: now.toISOString() } },
      { completedAt: { exists: false } },
      { hasError: { not_equals: true } },
    ],
  };
  const { rows, exhausted } = await collectBatches({
    want: SHOWN + 1,
    fetch: async (page) => {
      const { docs } = await req.payload.find({
        collection: "payload-jobs",
        where,
        sort: ["waitUntil", "id"],
        limit: BATCH,
        page,
        pagination: false,
        depth: 0,
        overrideAccess: true,
      });
      return docs as Job[];
    },
    keep: async (jobs) => {
      const scheduled = jobs.flatMap((job) => {
        const target = targetOf(job);
        return target && job.waitUntil ? [{ job, target, when: new Date(job.waitUntil) }] : [];
      });
      const readable = await readableTargets(
        req,
        permissions,
        scheduled.map(({ target }) => target)
      );
      const visible = scheduled.filter(({ target }) => isReadable(readable, target));
      const mayPublish = await Promise.all(
        visible.map(({ target }) => canPublishTarget(req, permissions, target))
      );
      return visible
        .filter((_, index) => mayPublish[index])
        .map(({ job, target, when }): ScheduledItem => {
          const title =
            "global" in target
              ? undefined
              : documentTitle(
                  req,
                  target.collection,
                  readable.docs.get(targetKey(target)) ?? { id: target.id }
                );
          return {
            key: String(job.id),
            when,
            type: job.input?.type === "unpublish" ? "unpublish" : "publish",
            ...targetLink(req, target, title),
          };
        });
    },
  });
  return { items: rows.slice(0, SHOWN), incomplete: rows.length > SHOWN || !exhausted };
};

export const ScheduledWidget = async ({ req, permissions }: WidgetServerProps) => {
  const t = translate(req);
  const now = new Date();
  let scheduled: Awaited<ReturnType<typeof loadScheduled>>;
  try {
    scheduled = await loadScheduled(req, permissions, now);
  } catch (error) {
    return failedFrame(req, t("scheduledTitle"), error);
  }
  const { items, incomplete } = scheduled;
  return (
    <WidgetFrame
      count={incomplete ? `${items.length}+` : items.length}
      empty={t("scheduledEmpty")}
      title={t("scheduledTitle")}
    >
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
                text={(when) =>
                  t(item.type === "publish" ? "scheduledPublish" : "scheduledUnpublish", { when })
                }
              />
            ),
          }))}
        />
      ) : null}
    </WidgetFrame>
  );
};
