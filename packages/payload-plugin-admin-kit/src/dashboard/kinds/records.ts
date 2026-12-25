import type { RecordListSpec, RowsModel, WidgetState } from "../../types";
import type { KindContext } from "../context";
import { type QuerySpec, settleQuery } from "../query";
import { depthFor, publishedIds, rowItem, rowPaths } from "../values";

const DEFAULT_LIMIT = 5;

export const loadRecords = (
  ctx: KindContext,
  widget: RecordListSpec
): Promise<WidgetState<RowsModel>> =>
  settleQuery(
    ctx,
    widget,
    async (query, spec: QuerySpec<RecordListSpec>) => {
      const { collection } = spec;
      const { docs, totalDocs } = await query.list.rows({
        sort: spec.sort,
        limit: spec.limit ?? DEFAULT_LIMIT,
        depth: depthFor({
          paths: rowPaths(spec.row),
          images: spec.row?.image ? [spec.row.image] : [],
        }),
      });
      const published = await publishedIds(ctx.req, { collection, docs, row: spec.row });
      return {
        total: totalDocs,
        href: (await query.link()) ?? query.list.href,
        rows: docs.map((doc) =>
          rowItem(ctx.req, collection, doc, { row: spec.row, date: spec.date, published })
        ),
      };
    },
    (model) => model.rows.length === 0
  );
