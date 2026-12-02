import { aggregate, bucketFor } from "../../data.js";
import type {
  MetricModel,
  MetricSpec,
  MetricsModel,
  MetricsSpec,
  WidgetState,
} from "../../types.js";
import {
  contextRoles,
  type KindContext,
  linkHref,
  ready,
  refusal,
  settle,
  specLabel,
} from "../context.js";

const query = async (ctx: KindContext, spec: MetricSpec): Promise<MetricModel> => {
  if (spec.load) {
    return spec.load({ req: ctx.req, range: ctx.range });
  }
  const collection = spec.collection as string;
  const dated = spec.date !== undefined;
  const result = await aggregate(ctx.req, {
    collection,
    where: spec.where,
    date: spec.date,
    range: dated ? ctx.range : undefined,
    compare: dated && spec.compare === "previous-period",
    bucket: dated && spec.spark ? bucketFor(ctx.range.days) : undefined,
    sum: spec.sum,
    draft: spec.draft,
  });
  const href = await linkHref(ctx.req, collection, spec.link, spec.where);
  return {
    value: result.total,
    ...(result.previousTotal === undefined ? {} : { previous: result.previousTotal }),
    ...(result.buckets && spec.spark
      ? { spark: result.buckets.map((bucket) => bucket.value) }
      : {}),
    ...(href ? { href } : {}),
  };
};

export const loadMetric = (ctx: KindContext, spec: MetricSpec): Promise<WidgetState<MetricModel>> =>
  settle(
    ctx,
    {
      collection: spec.load ? undefined : spec.collection,
      label: specLabel(ctx.req, spec, ctx.key),
    },
    async () => ready(await query(ctx, spec))
  );

export const loadMetrics = (
  ctx: KindContext,
  spec: MetricsSpec
): Promise<WidgetState<MetricsModel>> =>
  settle(ctx, { label: specLabel(ctx.req, spec, ctx.key) }, async () => {
    const widgets = ctx.options.dashboard?.widgets ?? {};
    const access = { options: ctx.options, roles: contextRoles(ctx), permissions: ctx.permissions };
    const entries = spec.items.flatMap((key) => {
      const item = widgets[key];
      return item?.kind === "metric" && !refusal(item, access) ? [{ key, item }] : [];
    });
    if (entries.length === 0) {
      return { state: "no-access", label: specLabel(ctx.req, spec, ctx.key) };
    }
    const items = await Promise.all(
      entries.map(async ({ key, item }) => ({
        key,
        label: specLabel(ctx.req, item, key),
        result: await loadMetric({ ...ctx, key }, item),
      }))
    );
    return ready({ items });
  });
