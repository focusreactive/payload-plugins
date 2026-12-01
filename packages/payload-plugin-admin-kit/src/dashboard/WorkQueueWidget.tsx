import type { PayloadRequest, WidgetServerProps } from "payload";

import { findAsViewer, resolveQueue } from "../data.js";
import type { QueueOptions } from "../types.js";
import { kitOptions } from "../options.js";
import { WidgetFrame } from "../ui/WidgetFrame.js";
import { failedFrame, Rows, type Row } from "./parts.js";
import {
  adminHref,
  collectionName,
  documentHref,
  documentTitle,
  labelText,
  translate,
} from "./shared.js";

const ROWS = 5;

export type WorkQueueState =
  | { kind: "pick" }
  | { kind: "missing"; queue: QueueOptions }
  | { kind: "rows"; queue: QueueOptions; rows: Row[]; totalDocs: number; href: string };

export const loadWorkQueue = async (
  req: PayloadRequest,
  widgetData: Record<string, unknown> | undefined
): Promise<WorkQueueState> => {
  const queues = kitOptions(req.payload.config).queues ?? {};
  const key = widgetData?.queue;
  const queue = typeof key === "string" && Object.hasOwn(queues, key) ? queues[key] : undefined;
  if (!queue) {
    return { kind: "pick" };
  }
  const resolved = await resolveQueue(req, queue);
  if (!resolved) {
    return { kind: "missing", queue };
  }
  const { docs, totalDocs } = await findAsViewer(req, {
    collection: queue.collection,
    where: resolved.where,
    draft: true,
    limit: ROWS,
    depth: 0,
  });
  return {
    kind: "rows",
    queue,
    totalDocs,
    href: `${adminHref(req, `/collections/${queue.collection}`)}?preset=${encodeURIComponent(String(resolved.presetId))}`,
    rows: (docs as Record<string, unknown>[]).map((doc) => ({
      key: String(doc.id),
      href: documentHref(req, queue.collection, doc.id as string | number),
      title: documentTitle(req, queue.collection, doc),
    })),
  };
};

export const WorkQueueWidget = async ({ req, widgetData }: WidgetServerProps) => {
  const t = translate(req);
  let state: WorkQueueState;
  try {
    state = await loadWorkQueue(req, widgetData);
  } catch (error) {
    return failedFrame(req, t("workQueueTitle"), error);
  }
  if (state.kind === "pick") {
    return <WidgetFrame empty={t("workQueuePick")} title={t("workQueueTitle")} />;
  }
  const title = labelText(req, state.queue.label, t("workQueueTitle"));
  if (state.kind === "missing") {
    return (
      <WidgetFrame
        empty={t("workQueueMissing", {
          preset: state.queue.preset,
          collection: collectionName(req, state.queue.collection),
        })}
        title={title}
      />
    );
  }
  return (
    <WidgetFrame
      count={state.totalDocs}
      empty={t("workQueueEmpty")}
      title={title}
      viewAll={{ href: state.href, label: t("widgetViewAll") }}
    >
      {state.rows.length > 0 ? <Rows rows={state.rows} /> : null}
    </WidgetFrame>
  );
};
