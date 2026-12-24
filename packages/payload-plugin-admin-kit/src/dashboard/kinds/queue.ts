import { QUEUE_SORT } from "../../constants";
import type { QueueSpec, RowsModel, WidgetState } from "../../types";
import { type KindContext, ready, settle, specLabel } from "../context";
import { collectionName, translate } from "../shared";
import { depthFor, publishedIds, rowItem, rowPaths } from "../values";

const DEFAULT_LIMIT = 5;
const HOUR = 3_600_000;

export const loadQueue = (ctx: KindContext, spec: QueueSpec): Promise<WidgetState<RowsModel>> => {
  const queues = ctx.options.queues ?? {};
  const queue = Object.hasOwn(queues, spec.queue) ? queues[spec.queue] : undefined;
  const t = translate(ctx.req);
  return settle(
    ctx,
    { collection: queue?.collection, label: specLabel(ctx.req, spec, ctx.key) },
    async () => {
      if (spec.load) {
        const model = await spec.load({ req: ctx.req, range: ctx.range });
        return model && model.rows.length > 0 ? ready(model) : { state: "empty" };
      }
      if (!queue) {
        return { state: "error", message: t("workQueueUnknown", { queue: spec.queue }) };
      }
      const view = await ctx.lists.savedViews.queue(spec.queue);
      if (!view) {
        return {
          state: "error",
          message: t("workQueueMissing", {
            preset: queue.preset,
            collection: collectionName(ctx.req, queue.collection),
          }),
        };
      }
      const list = ctx.lists.open({
        collection: queue.collection,
        savedView: { id: view.id, where: view.where },
        draft: spec.draft,
      });
      const { docs, totalDocs } = await list.rows({
        sort: QUEUE_SORT,
        limit: spec.limit ?? DEFAULT_LIMIT,
        depth: depthFor({
          paths: rowPaths(spec.row),
          images: spec.row?.image ? [spec.row.image] : [],
        }),
      });
      if (docs.length === 0) {
        return { state: "empty" };
      }
      const published = await publishedIds(ctx, {
        collection: queue.collection,
        docs,
        row: spec.row,
      });
      const now = Date.now();
      return ready({
        total: totalDocs,
        href: view.list.href,
        rows: docs.map((doc) => {
          const row = rowItem(ctx.req, queue.collection, doc, {
            row: { ...spec.row, aside: spec.row?.aside ?? "age" },
            published,
          });
          const created = Date.parse(String(doc.createdAt));
          return spec.lateAfterHours === undefined || Number.isNaN(created)
            ? row
            : { ...row, late: now - created > spec.lateAfterHours * HOUR };
        }),
      });
    }
  );
};
