import type { Payload } from "payload";

import { accentWarnings, parseAccent } from "./branding/accent.js";
import { dashboardWarnings } from "./dashboard/config.js";
import { checkSidebarPlacement, unplacedMessage } from "./drift.js";
import type { AdminKitOptions, QueueOptions } from "./types.js";

const PRESETS = "payload-query-presets";

const presetWarning = async (
  payload: Payload,
  key: string,
  queue: QueueOptions
): Promise<string | undefined> => {
  const { totalDocs } = await payload.count({
    collection: PRESETS,
    overrideAccess: true,
    where: {
      and: [
        { title: { equals: queue.preset } },
        { relatedCollection: { equals: queue.collection } },
        { isShared: { equals: true } },
      ],
    },
  });
  if (totalDocs === 0) {
    return `admin-kit: queue "${key}" names the preset "${queue.preset}" on "${queue.collection}", but no shared preset has that title, so the queue is hidden. Create the preset in the list and share it with everyone, or fix the title in queues.`;
  }
  if (totalDocs > 1) {
    return `admin-kit: ${totalDocs} shared presets on "${queue.collection}" are titled "${queue.preset}"; queue "${key}" uses the oldest. Rename the others.`;
  }
  return undefined;
};

const queueWarnings = async (payload: Payload, options: AdminKitOptions): Promise<string[]> => {
  const queues = Object.entries(options.queues ?? {});
  if (queues.length === 0) {
    return [];
  }
  if (!payload.collections[PRESETS]) {
    return [
      `admin-kit: queues need query presets. Set enableQueryPresets: true on ${[...new Set(queues.map(([, queue]) => `"${queue.collection}"`))].join(", ")}.`,
    ];
  }
  const found = await Promise.all(
    queues.map(([key, queue]) =>
      presetWarning(payload, key, queue).catch(
        (error: unknown) =>
          `admin-kit: could not look up the preset of queue "${key}": ${error instanceof Error ? error.message : String(error)}`
      )
    )
  );
  return found.filter((warning) => warning !== undefined);
};

export const devWarnings = async (
  payload: Payload,
  options: AdminKitOptions
): Promise<string[]> => {
  const { unplaced } = checkSidebarPlacement(payload.config);
  return [
    ...(unplaced.length > 0 ? [unplacedMessage(unplaced)] : []),
    ...(options.branding?.accent ? accentWarnings(parseAccent(options.branding.accent)) : []),
    ...dashboardWarnings(payload.config, options),
    ...(await queueWarnings(payload, options)),
  ];
};
