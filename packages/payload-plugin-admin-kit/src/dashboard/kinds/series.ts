import { aggregate, bucketFor } from "../../data.js";
import type { Bucket, Range, SeriesModel, TimeSeriesSpec, WidgetState } from "../../types.js";
import { type KindContext, linkHref, ready, settle, specLabel } from "../context.js";
import { listHref } from "../shared.js";

export const seriesBucket = (spec: TimeSeriesSpec, range: Range): Bucket =>
  spec.bucket && spec.bucket !== "auto" ? spec.bucket : bucketFor(range.days);

export const loadSeries = (
  ctx: KindContext,
  spec: TimeSeriesSpec
): Promise<WidgetState<SeriesModel>> =>
  settle(
    ctx,
    {
      collection: spec.load ? undefined : spec.collection,
      label: specLabel(ctx.req, spec, ctx.key),
    },
    async () => {
      if (spec.load) {
        return ready(await spec.load({ req: ctx.req, range: ctx.range }));
      }
      const collection = spec.collection as string;
      const compare = spec.compare === "previous-period";
      const bucket = seriesBucket(spec, ctx.range);
      const result = await aggregate(ctx.req, {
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
          (await linkHref(ctx.req, collection, spec.link, spec.where)) ??
          listHref(ctx.req, collection),
      });
    }
  );
