import type { RecordListSpec, RowsModel, WidgetState } from "../../types.js";
import {
  type KindContext,
  linkHref,
  type QuerySpec,
  ready,
  settleQuery,
  windowOf,
} from "../context.js";
import { depthFor, rowItem, rowPaths } from "../values.js";

const DEFAULT_LIMIT = 5;

export const loadRecords = (
  ctx: KindContext,
  widget: RecordListSpec
): Promise<WidgetState<RowsModel>> =>
  settleQuery(
    ctx,
    widget,
    async (spec: QuerySpec<RecordListSpec>) => {
      const { collection } = spec;
      const list = ctx.lists.open({
        collection,
        where: spec.where,
        window: windowOf(ctx, spec.date),
        draft: spec.draft,
      });
      const { docs, totalDocs } = await list.rows({
        sort: spec.sort,
        limit: spec.limit ?? DEFAULT_LIMIT,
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
          (await linkHref(ctx, list, spec.link, {
            where: spec.where,
            window: windowOf(ctx, spec.date),
          })) ?? list.href,
        rows: docs.map((doc) =>
          rowItem(ctx.req, collection, doc, { row: spec.row, date: spec.date })
        ),
      });
    },
    (model) => model.rows.length === 0
  );
