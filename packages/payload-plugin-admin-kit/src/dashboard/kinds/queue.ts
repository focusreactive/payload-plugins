import { findAsViewer, queueHref, resolveQueue } from "../../data.js";
import type { QueueSpec, RowsModel, WidgetState } from "../../types.js";
import { type KindContext, ready, settle, specLabel } from "../context.js";
import { collectionName, translate } from "../shared.js";
import { depthFor, rowItem, rowPaths } from "../values.js";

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
        return model.rows.length > 0 ? ready(model) : { state: "empty" };
      }
      if (!queue) {
        return { state: "error", message: t("workQueueUnknown", { queue: spec.queue }) };
      }
      const resolved = await resolveQueue(ctx.req, queue);
      if (!resolved) {
        return {
          state: "error",
          message: t("workQueueMissing", {
            preset: queue.preset,
            collection: collectionName(ctx.req, queue.collection),
          }),
        };
      }
      const { docs, totalDocs } = await findAsViewer(ctx.req, {
        collection: queue.collection,
        where: resolved.where,
        sort: "createdAt",
        draft: true,
        limit: spec.limit ?? DEFAULT_LIMIT,
        depth: depthFor({
          paths: rowPaths(spec.row),
          images: spec.row?.image ? [spec.row.image] : [],
        }),
      });
      if (docs.length === 0) {
        return { state: "empty" };
      }
      const now = Date.now();
      return ready({
        total: totalDocs,
        href: queueHref(ctx.req.payload.config.routes.admin, queue.collection, resolved.presetId),
        rows: (docs as Record<string, unknown>[]).map((doc) => {
          const row = rowItem(ctx.req, queue.collection, doc, {
            row: { ...spec.row, aside: spec.row?.aside ?? "age" },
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
