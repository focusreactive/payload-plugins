import { createGuardedPlugin } from "@focus-reactive/payload-plugin-guard";

import type { SchedulePublicationPluginConfig } from "./types";
import {
  DEFAULT_CACHE_LIFETIME_SECONDS,
  DEFAULT_QUEUE,
  JOBS_COLLECTION,
  PLUGIN_NAME,
} from "./constants";
import { SCHEDULING_SKILL } from "./mcp/skill";
import { nextDueOf } from "./nextDue";
import { runDueSchedules } from "./runDueSchedules";
import { assertCacheLifetime, withRunSettings } from "./runSettings";
import { applySchedulePublish } from "./utils/applySchedulePublish";
import { guardScheduleJobs } from "./utils/guardScheduleJobs";
import { warnUnknownSlugs } from "./utils/warnUnknownSlugs";

const PREFIX = `[${PLUGIN_NAME}]`;

export const schedulePublicationPlugin = createGuardedPlugin<
  SchedulePublicationPluginConfig,
  never
>({
  name: PLUGIN_NAME,
  capabilities: [],
  reads: (_options, config) => [config.admin.user, JOBS_COLLECTION],
  setup: ({ config, options, guard }) => {
    const {
      collections = [],
      globals = [],
      queue = DEFAULT_QUEUE,
      secret,
      schedulePublish,
      cacheLifetimeSeconds = DEFAULT_CACHE_LIFETIME_SECONDS,
    } = options;
    assertCacheLifetime(cacheLifetimeSeconds);

    if (secret) {
      guard.endpoint({
        kind: "machine",
        secret,
        method: "get",
        path: "/run",
        handler: async ({ req }) => {
          await runDueSchedules(req.payload, queue);
          return { ok: true };
        },
      });
    } else {
      console.warn(
        `${PREFIX} The "secret" option is empty, so GET /api/${PLUGIN_NAME}/run is not registered. That is fine when a private function calls runScheduledPublish. Otherwise set the secret (likely CRON_SECRET), or due documents stay unpublished.`
      );
    }

    guard.skill(SCHEDULING_SKILL);

    warnUnknownSlugs(collections, config.collections, "collection");
    warnUnknownSlugs(globals, config.globals, "global");

    const onInit = config.onInit;
    return {
      ...withRunSettings(config, {
        secret: secret ?? "",
        queue,
        cacheLifetimeSeconds,
        nextDue: (payload) => nextDueOf(guard.system, payload, queue),
      }),
      collections: applySchedulePublish(config.collections, collections, schedulePublish),
      globals: applySchedulePublish(config.globals, globals, schedulePublish),
      onInit: async (payload) => {
        guardScheduleJobs(payload, guard.system, queue);
        await onInit?.(payload);
      },
    };
  },
});
