import { setTimeout } from "node:timers/promises";

import { revalidateTag } from "next/cache.js";
import { after } from "next/server.js";
import type { Payload } from "payload";

import { INVALIDATION_SETTLE_MS, PLUGIN_NAME } from "./constants";
import { runSettingsOf } from "./runSettings";

export const nextDueTag = (queue: string) => `${PLUGIN_NAME}:next-due:${queue}`;

const pickedUpWithin = (cacheLifetimeSeconds: number) =>
  `the run route picks the change up within ${cacheLifetimeSeconds} seconds plus one cron step`;

export const invalidateNextDue = (payload: Payload) => {
  const settings = runSettingsOf(payload.config);
  if (!settings) {
    return;
  }
  const { queue, cacheLifetimeSeconds } = settings;
  try {
    after(async () => {
      await setTimeout(INVALIDATION_SETTLE_MS);
      try {
        revalidateTag(nextDueTag(queue), { expire: 0 });
      } catch (error) {
        payload.logger.error(
          { err: error },
          `[${PLUGIN_NAME}] Clearing the cached next due time failed after a schedule changed; ${pickedUpWithin(cacheLifetimeSeconds)}.`
        );
      }
    });
  } catch (error) {
    payload.logger.warn(
      `[${PLUGIN_NAME}] Could not defer clearing the cached next due time (${error instanceof Error ? error.message : String(error)}); ${pickedUpWithin(cacheLifetimeSeconds)}.`
    );
  }
};
