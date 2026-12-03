import { aggregateList, bucketFor } from "../../data.js";
import type { Bucket, Range, SeriesModel, TimeSeriesSpec, WidgetState } from "../../types.js";
import {
  type KindContext,
  linkHref,
  type QuerySpec,
  ready,
  settleQuery,
  windowOf,
} from "../context.js";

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
        range: ctx.range,
        bucket,
        compare,
        sum: spec.sum,
        draft: spec.draft,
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
        href:
          (await linkHref(ctx, list, spec.link, {
            where: spec.where,
            window: windowOf(ctx, spec.date),
          })) ?? list.href,
      });
    },
    (model) => model.total === 0 && !model.previousTotal
  );
