import { aggregateList, bucketFor } from "../../data";
import type { MetricModel, MetricSpec, MetricsModel, MetricsSpec, WidgetState } from "../../types";
import {
  bandMembers,
  type KindContext,
  linkHref,
  narrowingOf,
  type QuerySpec,
  ready,
  settle,
  settleQuery,
  specLabel,
} from "../context";

export const loadMetric = (
  ctx: KindContext,
  widget: MetricSpec
): Promise<WidgetState<MetricModel>> =>
  settleQuery(ctx, widget, async (spec: QuerySpec<MetricSpec>) => {
    const { collection } = spec;
    const dated = spec.date !== undefined;
    const narrowing = narrowingOf(ctx, spec);
    const list = ctx.lists.open({ collection, ...narrowing });
    const result = await aggregateList(ctx.req, list, {
      collection,
      date: spec.date,
      range: dated ? ctx.range : undefined,
      compare: dated && spec.compare === "previous-period",
      bucket: dated && spec.spark ? bucketFor(ctx.range.days) : undefined,
      sum: spec.sum,
    });
    const href = await linkHref(ctx, list, spec.link, narrowing);
    return {
      value: result.total,
      ...(result.previousTotal === undefined ? {} : { previous: result.previousTotal }),
      ...(result.buckets && spec.spark
        ? { spark: result.buckets.map((bucket) => bucket.value) }
        : {}),
      ...(href ? { href } : {}),
    };
  });

export const loadMetrics = (
  ctx: KindContext,
  spec: MetricsSpec
): Promise<WidgetState<MetricsModel>> =>
  settle(ctx, { label: specLabel(ctx.req, spec, ctx.key) }, async () => {
    const members = bandMembers(spec, ctx);
    if (members.length === 0) {
      return { state: "no-access", label: specLabel(ctx.req, spec, ctx.key) };
    }
    const items = await Promise.all(
      members.map(async ({ key, item }) => ({
        key,
        label: specLabel(ctx.req, item, key),
        result: await loadMetric({ ...ctx, key }, item),
      }))
    );
    return ready({ items });
  });
