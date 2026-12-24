import { aggregateList, bucketFor } from "../../data";
import type { Bucket, Range, SeriesModel, TimeSeriesSpec, WidgetState } from "../../types";
import {
  type KindContext,
  linkHref,
  narrowingOf,
  type QuerySpec,
  ready,
  settleQuery,
} from "../context";

export const seriesBucket = (spec: TimeSeriesSpec, range: Range): Bucket =>
  spec.bucket && spec.bucket !== "auto" ? spec.bucket : bucketFor(range.days);

export const loadSeries = (
  ctx: KindContext,
  widget: TimeSeriesSpec
): Promise<WidgetState<SeriesModel>> =>
  settleQuery(
    ctx,
    widget,
    async (spec: QuerySpec<TimeSeriesSpec>) => {
      const { collection } = spec;
      const compare = spec.compare === "previous-period";
      const bucket = seriesBucket(spec, ctx.range);
      const narrowing = narrowingOf(ctx, spec);
      const list = ctx.lists.open({ collection, ...narrowing });
      const result = await aggregateList(ctx.req, list, {
        collection,
        date: spec.date,
        range: ctx.range,
        bucket,
        compare,
        sum: spec.sum,
      });
      if (result.total === 0 && !result.previousTotal) {
        return { state: "empty" };
      }
      return ready({
        bucket,
        total: result.total,
        ...(compare ? { previousTotal: result.previousTotal ?? 0 } : {}),
        points: (result.buckets ?? []).map((point) => ({
          start: point.start,
          current: point.value,
          ...(compare ? { previous: point.previous ?? 0 } : {}),
        })),
        href: (await linkHref(ctx, list, spec.link, narrowing)) ?? list.href,
      });
    },
    (model) => model.total === 0 && !model.previousTotal
  );
