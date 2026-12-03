import type { PayloadRequest, SanitizedPermissions, Where } from "payload";

import { AggregateLimitError, isForbidden } from "../data.js";
import { allowedFor, viewerRoles } from "../roles.js";
import type {
  AdminKitOptions,
  Loader,
  Range,
  WidgetLink,
  WidgetSpec,
  WidgetState,
} from "../types.js";
import type { SavedViews } from "../saved-view.js";
import type { ListWindow, ViewerList, ViewerListArgs } from "../viewer-list.js";
import { canRead, collectionName, labelText, translate } from "./shared.js";

export type KindLists = { open(args: ViewerListArgs): ViewerList; savedViews: SavedViews };

export type KindContext = {
  req: PayloadRequest;
  permissions: SanitizedPermissions | undefined;
  range: Range;
  options: AdminKitOptions;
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
    return await run();
  } catch (error) {
    if (isForbidden(error)) {
      return {
        state: "no-access",
        label: collection ? collectionName(ctx.req, collection) : label,
      };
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
  query: (spec: Q) => Promise<WidgetState<M>>,
  isEmpty: (model: M) => boolean = () => false
): Promise<WidgetState<M>> => {
  const label = labelText(ctx.req, spec.label, ctx.key);
  return spec.load
    ? settle(ctx, { label }, async () => {
        const model = await spec.load({ req: ctx.req, range: ctx.range });
        return model === undefined || isEmpty(model) ? { state: "empty" } : ready(model);
      })
    : settle(ctx, { collection: spec.collection, label }, () => query(spec));
};

export const windowOf = (ctx: KindContext, date: string | undefined): ListWindow | undefined =>
  date ? { field: date, from: ctx.range.from, to: ctx.range.to } : undefined;

export const linkHref = async (
  ctx: KindContext,
  list: ViewerList,
  link: WidgetLink | undefined,
  narrow: { where?: Where; window?: ListWindow } = {}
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
  if (!view) {
    return list.href;
  }
  return narrow.where || narrow.window ? view.list.narrow(narrow).href : view.list.href;
};

export const specCollections = (spec: WidgetSpec, options: AdminKitOptions): string[] => {
  switch (spec.kind) {
    case "metric":
    case "timeSeries":
    case "breakdown":
    case "rankedList":
    case "recordList":
    case "photoCard":
    case "heatmap":
      return spec.load || !spec.collection ? [] : [spec.collection];
    case "queue": {
      const queues = options.queues ?? {};
      return Object.hasOwn(queues, spec.queue) ? [queues[spec.queue]?.collection ?? ""] : [];
    }
    case "contentHealth":
      return spec.checks.map((check) => check.collection);
    default:
      return [];
  }
};

type Refusal = { reason: "roles" | "collection"; collection?: string };

export const refusal = (
  spec: WidgetSpec,
  {
    options,
    roles,
    permissions,
  }: { options: AdminKitOptions; roles: string[]; permissions: SanitizedPermissions | undefined }
): Refusal | undefined => {
  if (!allowedFor(spec.roles, roles)) {
    return { reason: "roles" };
  }
  if (spec.kind === "metrics") {
    const widgets = options.dashboard?.widgets ?? {};
    const open = spec.items.some((key) => {
      const item = widgets[key];
      return item?.kind === "metric" && !refusal(item, { options, roles, permissions });
    });
    return open ? undefined : { reason: "roles" };
  }
  const collections = specCollections(spec, options);
  if (collections.length === 0 || collections.some((slug) => canRead(permissions, slug))) {
    return undefined;
  }
  return { reason: "collection", collection: collections[0] };
};

export const contextRoles = (ctx: KindContext) => viewerRoles(ctx.options, ctx.req.user);
