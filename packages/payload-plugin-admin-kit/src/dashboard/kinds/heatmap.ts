import { MAX_ROWS } from "../../constants.js";
import { AggregateLimitError, selectOf } from "../../data.js";
import type { HeatmapModel, HeatmapSpec, WidgetState } from "../../types.js";
import { type KindContext, type QuerySpec, ready, settleQuery, windowOf } from "../context.js";
import { valueAt } from "../values.js";

const DEFAULT_BINS = 6;
const WEEK = Array.from({ length: 7 }, (_, index) => new Date(Date.UTC(2026, 10, 30 + index)));

const hour = (value: number) => String(value).padStart(2, "0");

export const loadHeatmap = (
  ctx: KindContext,
  widget: HeatmapSpec
): Promise<WidgetState<HeatmapModel>> =>
  settleQuery(
    ctx,
    widget,
    async (spec: QuerySpec<HeatmapSpec>) => {
      const { collection, date } = spec;
      const docs = await ctx.lists
        .open({ collection, where: spec.where, window: windowOf(ctx, date), draft: spec.draft })
        .capped({ select: selectOf([date]), maxRows: MAX_ROWS });
      if (!docs) {
        throw new AggregateLimitError(collection, MAX_ROWS);
      }

      const bins = Math.min(24, Math.max(1, Math.round(spec.bins ?? DEFAULT_BINS)));
      const span = 24 / bins;
      const cells = WEEK.map(() => Array.from({ length: bins }, () => 0));
      for (const doc of docs) {
        const time = new Date(String(valueAt(doc, date)));
        if (Number.isNaN(time.getTime())) {
          continue;
        }
        const row = cells[(time.getUTCDay() + 6) % 7];
        const band = Math.min(bins - 1, Math.floor(time.getUTCHours() / span));
        if (row) {
          row[band] = (row[band] ?? 0) + 1;
        }
      }
      const max = Math.max(0, ...cells.flat());
      if (max === 0) {
        return { state: "empty" };
      }
      const weekday = new Intl.DateTimeFormat(ctx.req.i18n.language, {
        weekday: "short",
        timeZone: "UTC",
      });
      return ready({
        rows: WEEK.map((day) => weekday.format(day)),
        columns: Array.from(
          { length: bins },
          (_, index) => `${hour(Math.round(index * span))}–${hour(Math.round((index + 1) * span))}`
        ),
        cells,
        max,
      });
    },
    (model) => model.max === 0
  );
