import type { SelectType } from "payload";

import { AggregateLimitError, findAsViewer, listWhere } from "../../data.js";
import { MAX_ROWS } from "../../constants.js";
import type { HeatmapModel, HeatmapSpec, WidgetState } from "../../types.js";
import { type KindContext, ready, settle, specLabel } from "../context.js";
import { allOf, between, hasDrafts } from "../shared.js";
import { valueAt } from "../values.js";

const DEFAULT_BINS = 6;
const WEEK = Array.from({ length: 7 }, (_, index) => new Date(Date.UTC(2026, 10, 30 + index)));

const selectOf = (path: string): SelectType => {
  const [head = "", ...rest] = path.split(".");
  return { [head]: rest.length > 0 ? selectOf(rest.join(".")) : true } as SelectType;
};

const hour = (value: number) => String(value).padStart(2, "0");

export const loadHeatmap = (
  ctx: KindContext,
  spec: HeatmapSpec
): Promise<WidgetState<HeatmapModel>> =>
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
      const date = spec.date as string;
      const { docs } = await findAsViewer(ctx.req, {
        collection,
        where: allOf(
          await listWhere(ctx.req, collection, spec.where),
          between(date, ctx.range.from, ctx.range.to)
        ),
        select: selectOf(date),
        depth: 0,
        pagination: false,
        limit: MAX_ROWS + 1,
        draft: spec.draft ?? hasDrafts(ctx.req, collection),
      });
      if (docs.length > MAX_ROWS) {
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
    }
  );
