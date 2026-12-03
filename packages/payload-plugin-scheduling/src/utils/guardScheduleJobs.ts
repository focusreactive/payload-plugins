import {
  type CollectionBeforeDeleteHook,
  createLocalReq,
  type Payload,
  type TaskConfig,
} from "payload";

import { GuardError, project } from "@focus-reactive/payload-plugin-guard";

import { JOBS_COLLECTION, SCHEDULE_PUBLISH_TASK } from "../constants";
import {
  mayPublish,
  refuseUnlessTheSchedulerMayPublish,
  type SchedulingSystem,
  scheduleInputOf,
} from "../schedulingUser";

type TaskHandler = Extract<TaskConfig["handler"], (...args: never[]) => unknown>;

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

const routeAndCheckSchedules = (payload: Payload, system: SchedulingSystem, queue: string) => {
  const queueJob = payload.jobs.queue;
  payload.jobs.queue = (async (args: Parameters<typeof queueJob>[0]) => {
    if (!("task" in args) || args.task !== SCHEDULE_PUBLISH_TASK) {
      return queueJob(args);
    }
    const req = args.req ?? (await createLocalReq({}, payload));
    await refuseUnlessTheSchedulerMayPublish(system, req, scheduleInputOf(args.input));
    return queueJob({ ...args, queue });
  }) as typeof queueJob;
};

const refuseCancellingOthersSchedules =
  (system: SchedulingSystem): CollectionBeforeDeleteHook =>
  async ({ collection, id, req }) => {
    if (!req.user) {
      return;
    }
    const job = await system(
      req,
      "read the job a user is cancelling, to check their right on its document"
    )
      .findByID({ collection: collection.slug, id })
      .catch(() => null);
    const pending = project(job, (found) =>
      found && found.taskSlug === SCHEDULE_PUBLISH_TASK && !found.completedAt
        ? scheduleInputOf(found.input)
        : null
    );
    if (pending && !(await mayPublish(req, pending))) {
      throw new GuardError(403, "You may not cancel a scheduled publish of this document");
    }
  };

// Payload builds its jobs collection and schedulePublish task after every plugin has run, and runs
// jobs-collection hooks on queue and run only with `jobs.runHooks`, which breaks every job in 3.90.
export const guardScheduleJobs = (payload: Payload, system: SchedulingSystem, queue: string) => {
  runAsTheSchedulerOnly(payload, system);
  routeAndCheckSchedules(payload, system, queue);
  const jobs = payload.collections[JOBS_COLLECTION]?.config;
  if (jobs) {
    jobs.hooks.beforeDelete = [
      ...(jobs.hooks.beforeDelete ?? []),
      refuseCancellingOthersSchedules(system),
    ];
  }
};
