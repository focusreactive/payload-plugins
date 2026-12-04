import { aggregateList, bucketFor } from "../../data.js";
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
  type QuerySpec,
  ready,
  refusal,
  settle,
  settleQuery,
  specLabel,
  windowOf,
} from "../context.js";

export const loadMetric = (
  ctx: KindContext,
  widget: MetricSpec
): Promise<WidgetState<MetricModel>> =>
  settleQuery(ctx, widget, async (spec: QuerySpec<MetricSpec>) => {
    const { collection } = spec;
    const dated = spec.date !== undefined;
    const list = ctx.lists.open({
      collection,
      where: spec.where,
      window: windowOf(ctx, spec.date),
      draft: spec.draft,
    });
    const result = await aggregateList(ctx.req, list, {
      collection,
      where: spec.where,
      date: spec.date,
      range: dated ? ctx.range : undefined,
      compare: dated && spec.compare === "previous-period",
      bucket: dated && spec.spark ? bucketFor(ctx.range.days) : undefined,
      sum: spec.sum,
      draft: spec.draft,
    });
    const href = await linkHref(ctx, list, spec.link, {
      where: spec.where,
      window: windowOf(ctx, spec.date),
    });
    return ready({
      value: result.total,
      ...(result.previousTotal === undefined ? {} : { previous: result.previousTotal }),
      ...(result.buckets && spec.spark
        ? { spark: result.buckets.map((bucket) => bucket.value) }
        : {}),
      ...(href ? { href } : {}),
    });
  });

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
