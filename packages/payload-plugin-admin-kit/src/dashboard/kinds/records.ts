import { findAsViewer, listWhere } from "../../data.js";
import type { RecordListSpec, RowsModel, WidgetState } from "../../types.js";
import { type KindContext, linkHref, ready, settle, specLabel } from "../context.js";
import { allOf, between, hasDrafts, listHref } from "../shared.js";
import { depthFor, rowItem, rowPaths } from "../values.js";

const DEFAULT_LIMIT = 5;

export const loadRecords = (
  ctx: KindContext,
  spec: RecordListSpec
): Promise<WidgetState<RowsModel>> =>
  settle(
    ctx,
    {
      collection: spec.load ? undefined : spec.collection,
      label: specLabel(ctx.req, spec, ctx.key),
    },
    async () => {
      if (spec.load) {
        const model = await spec.load({ req: ctx.req, range: ctx.range });
        return model.rows.length > 0 ? ready(model) : { state: "empty" };
      }
      const collection = spec.collection as string;
      const { docs, totalDocs } = await findAsViewer(ctx.req, {
        collection,
        where: allOf(
          await listWhere(ctx.req, collection, spec.where),
          spec.date ? between(spec.date, ctx.range.from, ctx.range.to) : undefined
        ),
        sort: spec.sort,
        limit: spec.limit ?? DEFAULT_LIMIT,
        draft: spec.draft ?? hasDrafts(ctx.req, collection),
        depth: depthFor({
          paths: rowPaths(spec.row),
          images: spec.row?.image ? [spec.row.image] : [],
        }),
      });
      if (docs.length === 0) {
        return { state: "empty" };
      }
      return ready({
        total: totalDocs,
        href:
          (await linkHref(ctx.req, collection, spec.link, spec.where)) ??
          listHref(ctx.req, collection, spec.where),
        rows: (docs as Record<string, unknown>[]).map((doc) =>
          rowItem(ctx.req, collection, doc, { row: spec.row, date: spec.date })
        ),
      });
    }
  );
