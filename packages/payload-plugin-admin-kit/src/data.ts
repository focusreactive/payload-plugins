import type { PaginatedDocs, Payload, PayloadRequest, Where } from "payload";
import { combineWhereConstraints, formatAdminURL } from "payload/shared";

type ViewerForced = "overrideAccess" | "user" | "req" | "locale" | "fallbackLocale";
type FindArgs = Parameters<Payload["find"]>[0];

export const PRESETS = "payload-query-presets";

const asViewer = (req: PayloadRequest) => ({
  overrideAccess: false,
  req,
  user: req.user,
  locale: req.locale ?? undefined,
  fallbackLocale: req.fallbackLocale,
});

export const findAsViewer = (
  req: PayloadRequest,
  args: Omit<FindArgs, ViewerForced>
): Promise<PaginatedDocs> => req.payload.find({ ...args, ...asViewer(req) } as FindArgs);

export const listWhere = async (
  req: PayloadRequest,
  collection: string,
  where?: Where
): Promise<Where | undefined> => {
  const config = req.payload.collections[collection]?.config;
  const baseFilter = config?.admin?.baseFilter ?? config?.admin?.baseListFilter;
  if (!(config && baseFilter)) {
    return where;
  }
  const base = await baseFilter({
    limit: config.admin.pagination?.defaultLimit,
    page: 0,
    req,
    sort: typeof config.defaultSort === "string" ? config.defaultSort : undefined,
  } as Parameters<typeof baseFilter>[0]);
  const combined = combineWhereConstraints([where, base ?? undefined]);
  return Object.keys(combined).length > 0 ? combined : undefined;
};

export const countAsViewer = async (
  req: PayloadRequest,
  { collection, where }: { collection: string; where?: Where }
): Promise<number> => {
  const filtered = await listWhere(req, collection, where);
  if (req.payload.collections[collection]?.config.versions?.drafts) {
    const result = await findAsViewer(req, {
      collection,
      where: filtered,
      draft: true,
      limit: 1,
      depth: 0,
    });
    return result.totalDocs;
  }
  const { totalDocs } = await req.payload.count({
    collection,
    where: filtered,
    ...asViewer(req),
  } as Parameters<Payload["count"]>[0]);
  return totalDocs;
};

export const presetWhere = ({
  collection,
  preset,
}: {
  collection: string;
  preset: string;
}): Where => ({
  and: [
    { title: { equals: preset } },
    { relatedCollection: { equals: collection } },
    { isShared: { equals: true } },
  ],
});

export const queueHref = (
  adminRoute: string,
  collection: string,
  presetId: string | number
): string =>
  `${formatAdminURL({ adminRoute, path: `/collections/${collection}` })}?preset=${encodeURIComponent(String(presetId))}`;

export const resolveQueue = async (
  req: PayloadRequest,
  queue: { collection: string; preset: string }
): Promise<{ presetId: string | number; where?: Where } | undefined> => {
  const { docs } = await findAsViewer(req, {
    collection: PRESETS,
    where: presetWhere(queue),
    sort: "createdAt",
    limit: 1,
    pagination: false,
    depth: 0,
  });
  const preset = docs[0] as { id: string | number; where?: Where | null } | undefined;
  if (!preset) {
    return undefined;
  }
  return {
    presetId: preset.id,
    where: await listWhere(req, queue.collection, preset.where ?? undefined),
  };
};

export const canReadGlobal = async (req: PayloadRequest, slug: string): Promise<boolean> => {
  // With disableErrors a refused or unmatched read gives null; a never-saved readable global gives {}.
  const doc = await req.payload.findGlobal({
    slug,
    depth: 0,
    disableErrors: true,
    ...asViewer(req),
  } as Parameters<Payload["findGlobal"]>[0]);
  return doc !== null && doc !== undefined;
};

const DAY = 24 * 60 * 60 * 1000;

export const countsByDay = (
  req: PayloadRequest,
  {
    collection,
    field = "createdAt",
    days,
    where,
  }: { collection: string; field?: "createdAt" | "updatedAt"; days: number; where?: Where }
): Promise<{ date: string; count: number }[]> => {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const starts = Array.from(
    { length: days },
    (_, index) => new Date(today.getTime() - (days - 1 - index) * DAY)
  );
  return Promise.all(
    starts.map(async (start) => {
      const end = new Date(start.getTime() + DAY);
      const range: Where = {
        [field]: { greater_than_equal: start.toISOString(), less_than: end.toISOString() },
      };
      const count = await countAsViewer(req, {
        collection,
        where: combineWhereConstraints([where, range]),
      });
      return { date: start.toISOString().slice(0, 10), count };
    })
  );
};
