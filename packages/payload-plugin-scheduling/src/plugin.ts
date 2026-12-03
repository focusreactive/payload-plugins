import type { Payload, TaskConfig } from "payload";

import { createGuardedPlugin } from "@focus-reactive/payload-plugin-guard";

import type { SchedulePublicationPluginConfig } from "./types";
import { DEFAULT_QUEUE, JOBS_COLLECTION, PLUGIN_NAME, SCHEDULE_PUBLISH_TASK } from "./constants";
import {
  refuseUnlessTheSchedulerMayPublish,
  type SchedulingSystem,
  scheduleInputOf,
} from "./schedulingUser";
import { applySchedulePublish } from "./utils/applySchedulePublish";
import { overrideJobs } from "./utils/overrideJobs";
import { warnUnknownSlugs } from "./utils/warnUnknownSlugs";

const PREFIX = `[${PLUGIN_NAME}]`;

type TaskHandler = Extract<TaskConfig["handler"], (...args: never[]) => unknown>;

// Payload adds its schedulePublish task after every plugin has run, so it can only be wrapped once Payload is up.
const runAsTheSchedulerOnly = (payload: Payload, system: SchedulingSystem) => {
  const task = payload.config.jobs.tasks?.find(({ slug }) => slug === SCHEDULE_PUBLISH_TASK);
  if (!task || typeof task.handler !== "function") {
    return;
  }
  const publish = task.handler as TaskHandler;
  task.handler = (async (args: Parameters<TaskHandler>[0]) => {
    await refuseUnlessTheSchedulerMayPublish(system, args.req, scheduleInputOf(args.input));
    return publish(args);
  }) as TaskHandler;
};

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
    } = options;

    if (secret) {
      guard.endpoint({
        kind: "machine",
        secret,
        method: "get",
        path: "/run",
        handler: async ({ req }) => {
          // security-allow local-api: the bearer secret authenticates the cron; each due job re-checks the user who scheduled it
          await req.payload.jobs.run({ overrideAccess: true, queue });
          return { ok: true };
        },
      });
    } else {
      console.warn(
        `${PREFIX} The "secret" option is empty (likely CRON_SECRET is not set), so GET /api/${PLUGIN_NAME}/run is not registered.`
      );
    }

    warnUnknownSlugs(collections, config.collections, "collection");
    warnUnknownSlugs(globals, config.globals, "global");

    const onInit = config.onInit;
    return {
      ...config,
      collections: applySchedulePublish(config.collections, collections, schedulePublish),
      globals: applySchedulePublish(config.globals, globals, schedulePublish),
      jobs: overrideJobs(config.jobs, queue, guard.system),
      onInit: async (payload) => {
        runAsTheSchedulerOnly(payload, guard.system);
        await onInit?.(payload);
      },
    };
  },
});
