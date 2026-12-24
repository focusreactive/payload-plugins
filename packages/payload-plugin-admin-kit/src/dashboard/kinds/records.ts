import type { RecordListSpec, RowsModel, WidgetState } from "../../types";
import {
  type KindContext,
  linkHref,
  type QuerySpec,
  ready,
  settleQuery,
  windowOf,
} from "../context";
import { depthFor, publishedIds, rowItem, rowPaths } from "../values";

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
      const published = await publishedIds(ctx, { collection, docs, row: spec.row });
      return ready({
        total: totalDocs,
        href:
          (await linkHref(ctx, list, spec.link, {
            where: spec.where,
            window: windowOf(ctx, spec.date),
          })) ?? list.href,
        rows: docs.map((doc) =>
          rowItem(ctx.req, collection, doc, { row: spec.row, date: spec.date, published })
        ),
      });
    },
    (model) => model.rows.length === 0
  );
