import { bucketFor } from "../../data";
import type { MetricModel, MetricSpec, MetricsModel, MetricsSpec, WidgetState } from "../../types";
import { bandMembers, type KindContext, ready, specLabel } from "../context";
import { type QuerySpec, settleQuery } from "../query";

export const loadMetric = (
  ctx: KindContext,
  widget: MetricSpec
): Promise<WidgetState<MetricModel>> =>
  settleQuery(ctx, widget, async (query, spec: QuerySpec<MetricSpec>) => {
    const result = await query.totals({
      compare: spec.compare === "previous-period",
      bucket: spec.spark ? bucketFor(ctx.range.days) : undefined,
      sum: spec.sum,
    });
    const href = await query.link();
    return {
      value: result.total,
      ...(result.previousTotal === undefined ? {} : { previous: result.previousTotal }),
      ...(result.buckets && spec.spark
        ? { spark: result.buckets.map((bucket) => bucket.value) }
        : {}),
      ...(href ? { href } : {}),
    };
  });

export const loadMetrics = async (
  ctx: KindContext,
  spec: MetricsSpec
): Promise<WidgetState<MetricsModel>> => {
  const items = await Promise.all(
    bandMembers(spec, ctx).map(async ({ key, item }) => ({
      key,
      label: specLabel(ctx.req, item, key),
      result: await loadMetric({ ...ctx, key }, item),
    }))
  );
  return ready({ items });
};
