import type { PayloadRequest, SanitizedPermissions, WidgetServerProps } from "payload";

import { WidgetFrame } from "../ui/WidgetFrame.js";
import { failedFrame, Rows, When } from "./parts.js";
import { isReadable, readableTargets, targetKey, type Target } from "./readable.js";
import { adminHref, documentHref, documentTitle, globalName, translate } from "./shared.js";

const JOBS = 50;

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
): Promise<ScheduledItem[]> => {
  const { docs: jobs } = await req.payload.find({
    collection: "payload-jobs",
    where: {
      and: [
        { taskSlug: { equals: "schedulePublish" } },
        { waitUntil: { greater_than: now.toISOString() } },
        { completedAt: { exists: false } },
        { hasError: { not_equals: true } },
      ],
    },
    sort: "waitUntil",
    limit: JOBS,
    depth: 0,
    overrideAccess: true,
  });
  const scheduled = (jobs as Job[]).flatMap((job) => {
    const target = targetOf(job);
    return target && job.waitUntil ? [{ job, target, when: new Date(job.waitUntil) }] : [];
  });
  const readable = await readableTargets(
    req,
    permissions,
    scheduled.map(({ target }) => target)
  );
  return scheduled
    .filter(({ target }) => isReadable(readable, target))
    .map(({ job, target, when }) => ({
      key: String(job.id),
      when,
      type: job.input?.type === "unpublish" ? "unpublish" : "publish",
      ...("global" in target
        ? {
            title: globalName(req, target.global),
            href: adminHref(req, `/globals/${target.global}`),
          }
        : {
            title: documentTitle(
              req,
              target.collection,
              readable.docs.get(targetKey(target)) ?? { id: target.id }
            ),
            href: documentHref(req, target.collection, target.id),
          }),
    }));
};

export const ScheduledWidget = async ({ req, permissions }: WidgetServerProps) => {
  const t = translate(req);
  const now = new Date();
  let items: ScheduledItem[];
  try {
    items = await loadScheduled(req, permissions, now);
  } catch (error) {
    return failedFrame(req, t("scheduledTitle"), error);
  }
  return (
    <WidgetFrame count={items.length} empty={t("scheduledEmpty")} title={t("scheduledTitle")}>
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
