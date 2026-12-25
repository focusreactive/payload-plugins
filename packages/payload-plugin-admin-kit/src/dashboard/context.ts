import type { PayloadRequest, SanitizedPermissions } from "payload";

import { READ_LIMIT_MS } from "../constants";
import { AggregateLimitError, isForbidden } from "../data";
import { allowedFor } from "../roles";
import type {
  AdminKitOptions,
  Loader,
  MetricSpec,
  MetricsSpec,
  Range,
  WidgetLink,
  WidgetSpec,
  WidgetState,
} from "../types";
import type { SavedViews } from "../saved-view";
import { withTimeLimit } from "../time-limit";
import type { Narrowing, ViewerList, ViewerListArgs } from "../viewer-list";
import { labelText, translate } from "./shared";

export type KindLists = { open(args: ViewerListArgs): ViewerList; savedViews: SavedViews };

export type WidgetViewer = {
  options: AdminKitOptions;
  roles: string[];
  permissions: SanitizedPermissions | undefined;
};

export type KindContext = WidgetViewer & {
  req: PayloadRequest;
  range: Range;
  key: string;
  lists: KindLists;
};

export const ready = <M>(model: M): WidgetState<M> => ({ state: "ready", model });

export const settle = async <M>(
  ctx: KindContext,
  { collection, label }: { collection?: string; label: string },
  run: () => Promise<WidgetState<M>>
): Promise<WidgetState<M>> => {
  try {
    return await withTimeLimit(run(), READ_LIMIT_MS.widget);
  } catch (error) {
    if (isForbidden(error)) {
      return { state: "no-access", label };
    }
    if (error instanceof AggregateLimitError) {
      return {
        state: "error",
        message: translate(ctx.req)("widgetTooMany"),
        ...(collection ? { href: ctx.lists.open({ collection }).href } : {}),
      };
    }
    ctx.req.payload.logger.error({ err: error, msg: `admin-kit: the "${ctx.key}" widget failed` });
    return { state: "error" };
  }
};

export const specLabel = (req: PayloadRequest, spec: WidgetSpec, key: string) =>
  labelText(req, spec.label, key);

export type QuerySpec<S> = Extract<S, { load?: undefined }>;

export const settleQuery = <M, Q extends { collection: string }>(
  ctx: KindContext,
  spec: Pick<WidgetSpec, "label"> & ((Q & { load?: undefined }) | { load: Loader<M> }),
  query: (spec: Q) => Promise<M | undefined>,
  isEmpty: (model: M) => boolean = () => false
): Promise<WidgetState<M>> => {
  const label = labelText(ctx.req, spec.label, ctx.key);
  const collection = spec.load ? undefined : spec.collection;
  return settle(ctx, { collection, label }, async () => {
    const model = await (spec.load ? spec.load({ req: ctx.req, range: ctx.range }) : query(spec));
    return model === undefined || isEmpty(model) ? { state: "empty" } : ready(model);
  });
};

export const narrowingOf = (
  { range: { from, to } }: KindContext,
  { where, date, draft }: Omit<Narrowing, "window"> & { date?: string }
): Narrowing => ({ where, window: date ? { field: date, from, to } : undefined, draft });

export const linkHref = async (
  ctx: KindContext,
  list: ViewerList,
  link: WidgetLink | undefined,
  narrowing: Narrowing
): Promise<string | undefined> => {
  if (!link) {
    return undefined;
  }
  if (link === "list") {
    return list.href;
  }
  if ("href" in link) {
    return link.href;
  }
  const view = await ctx.lists.savedViews.find({ collection: list.collection, title: link.preset });
  return view ? view.list.narrow(narrowing).href : list.href;
};

type ScopedCollection = { slug: string; roles?: string[] };

// An undefined list means every collection or global.
type WidgetScope = {
  action: "read" | "create" | "update";
  collections?: ScopedCollection[];
  globals?: string[];
};

const reading = (slugs: string[] | undefined): WidgetScope => ({
  action: "read",
  collections: slugs?.map((slug) => ({ slug })),
  globals: [],
});

export const widgetScope = (spec: WidgetSpec, options: AdminKitOptions): WidgetScope => {
  switch (spec.kind) {
    case "metric":
    case "timeSeries":
    case "breakdown":
    case "rankedList":
    case "recordList":
    case "photoCard":
    case "heatmap":
      return reading(spec.load || !spec.collection ? undefined : [spec.collection]);
    case "queue": {
      const queues = options.queues ?? {};
      const queue = Object.hasOwn(queues, spec.queue) ? queues[spec.queue] : undefined;
      return reading(queue && [queue.collection]);
    }
    case "contentHealth":
      return reading(spec.checks.map((check) => check.collection));
    case "recent":
    case "stale":
      return reading(spec.collections);
    case "scheduled":
      return {
        action: "update",
        collections: spec.collections?.map((slug) => ({ slug })),
        globals: spec.globals,
      };
    case "quickActions":
      return {
        action: "create",
        collections: (spec.collections ?? options.create?.collections)?.map((entry) =>
          typeof entry === "string"
            ? { slug: entry }
            : { slug: entry.collection, roles: entry.roles }
        ),
        globals: [],
      };
    case "metrics":
    case "custom":
      return reading(undefined);
    default:
      spec satisfies never;
      return reading(undefined);
  }
};

export const isLimited = ({ collections, globals }: WidgetScope): boolean =>
  collections !== undefined && collections.length + (globals?.length ?? 0) > 0;

type EntityAccess = { read?: unknown; create?: unknown; update?: unknown };

const reaches = (
  { action, collections = [], globals }: WidgetScope,
  { permissions, roles }: WidgetViewer
): boolean => {
  const allows = (entity: EntityAccess | undefined) => Boolean(entity?.read && entity[action]);
  return (
    collections.some(
      (entry) => allowedFor(entry.roles, roles) && allows(permissions?.collections?.[entry.slug])
    ) ||
    (globals ?? Object.keys(permissions?.globals ?? {})).some((slug) =>
      allows(permissions?.globals?.[slug])
    )
  );
};

type Refusal = { reason: "roles" | "collection"; collection?: string };

const ownRefusal = (spec: WidgetSpec, viewer: WidgetViewer): Refusal | undefined => {
  if (!allowedFor(spec.roles, viewer.roles)) {
    return { reason: "roles" };
  }
  const scope = widgetScope(spec, viewer.options);
  if (!isLimited(scope) || reaches(scope, viewer)) {
    return undefined;
  }
  return {
    reason: "collection",
    ...(scope.action === "read" ? { collection: scope.collections?.[0]?.slug } : {}),
  };
};

export const bandMembers = (
  spec: MetricsSpec,
  viewer: WidgetViewer
): { key: string; item: MetricSpec }[] => {
  const widgets = viewer.options.dashboard?.widgets ?? {};
  return spec.items.flatMap((key) => {
    const item = widgets[key];
    return item?.kind === "metric" && !ownRefusal(item, viewer) ? [{ key, item }] : [];
  });
};

export const refusal = (spec: WidgetSpec, viewer: WidgetViewer): Refusal | undefined => {
  const isEmptyBand = spec.kind === "metrics" && bandMembers(spec, viewer).length === 0;
  return ownRefusal(spec, viewer) ?? (isEmptyBand ? { reason: "roles" } : undefined);
};
