import { bucketFor } from "../../data";
import type { Bucket, Range, SeriesModel, TimeSeriesSpec, WidgetState } from "../../types";
import type { KindContext } from "../context";
import { type QuerySpec, settleQuery } from "../query";

export const seriesBucket = (spec: TimeSeriesSpec, range: Range): Bucket =>
  spec.bucket && spec.bucket !== "auto" ? spec.bucket : bucketFor(range.days);

export const loadSeries = (
  ctx: KindContext,
  widget: TimeSeriesSpec
): Promise<WidgetState<SeriesModel>> =>
  settleQuery(
    ctx,
    widget,
    async (query, spec: QuerySpec<TimeSeriesSpec>) => {
      const compare = spec.compare === "previous-period";
      const bucket = seriesBucket(spec, ctx.range);
      const result = await query.totals({ bucket, compare, sum: spec.sum });
      return {
        bucket,
        total: result.total,
        ...(compare ? { previousTotal: result.previousTotal ?? 0 } : {}),
        points: (result.buckets ?? []).map((point) => ({
          start: point.start,
          current: point.value,
          ...(compare ? { previous: point.previous ?? 0 } : {}),
        })),
        href: (await query.link()) ?? query.list.href,
      };
    },
    (model) => model.total === 0
  );
