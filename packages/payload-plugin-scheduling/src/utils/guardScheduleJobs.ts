import {
  type CollectionAfterDeleteHook,
  type CollectionBeforeDeleteHook,
  createLocalReq,
  type Payload,
  type TaskConfig,
} from "payload";

import { GuardError, project } from "@focus-reactive/payload-plugin-guard";

import { JOBS_COLLECTION, SCHEDULE_PUBLISH_TASK } from "../constants";
import { invalidateNextDue } from "../invalidateNextDue";
import {
  mayPublish,
  refuseUnlessTheSchedulerMayPublish,
  type SchedulingSystem,
  scheduleInputOf,
} from "../schedulingUser";

type TaskHandler = Extract<TaskConfig["handler"], (...args: never[]) => unknown>;

const guarded = new WeakSet<object>();

const onceFor = (target: object, attach: () => void) => {
  if (guarded.has(target)) {
    return;
  }
  guarded.add(target);
  attach();
};

const namesNoTarget = (input: unknown) => {
  const { doc, global } = (input ?? {}) as Record<string, unknown>;
  return doc == null && global == null;
};

const runAsTheSchedulerOnly = (payload: Payload, system: SchedulingSystem) => {
  const task = payload.config.jobs.tasks?.find(({ slug }) => slug === SCHEDULE_PUBLISH_TASK);
  if (!task) {
    return;
  }
  if (typeof task.handler !== "function") {
    throw new TypeError(
      `[scheduling] the ${SCHEDULE_PUBLISH_TASK} task has no handler function to guard, so schedules would run without the access re-check`
    );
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
    if (namesNoTarget(args.input)) {
      return;
    }
    const req = args.req ?? (await createLocalReq({}, payload));
    await refuseUnlessTheSchedulerMayPublish(system, req, scheduleInputOf(args.input));
    const job = await queueJob({ ...args, queue });
    invalidateNextDue(payload);
    return job;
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

const invalidateOnCancel: CollectionAfterDeleteHook = ({ doc, req }) => {
  if (doc.taskSlug === SCHEDULE_PUBLISH_TASK && !doc.completedAt) {
    invalidateNextDue(req.payload);
  }
};

// Attached at start: Payload builds the jobs collection after every plugin has run, and `jobs.runHooks` breaks every job in 3.90.
export const guardScheduleJobs = (payload: Payload, system: SchedulingSystem, queue: string) => {
  onceFor(payload.config.jobs, () => runAsTheSchedulerOnly(payload, system));
  onceFor(payload.jobs, () => routeAndCheckSchedules(payload, system, queue));
  const jobs = payload.collections[JOBS_COLLECTION]?.config;
  if (jobs) {
    onceFor(jobs, () => {
      jobs.hooks.beforeDelete = [
        ...(jobs.hooks.beforeDelete ?? []),
        refuseCancellingOthersSchedules(system),
      ];
      jobs.hooks.afterDelete = [...(jobs.hooks.afterDelete ?? []), invalidateOnCancel];
    });
  }
};
