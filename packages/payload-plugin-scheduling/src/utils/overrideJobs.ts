import type { CollectionBeforeChangeHook, CollectionBeforeDeleteHook, JobsConfig } from "payload";

import { GuardError, project, system } from "@focus-reactive/payload-plugin-guard";

import { SCHEDULE_PUBLISH_TASK } from "../constants";
import { mayPublish, refuseUnlessTheSchedulerMayPublish, scheduleInputOf } from "../schedulingUser";

const routeAndCheckSchedules =
  (queue: string): CollectionBeforeChangeHook =>
  async ({ data, operation, req }) => {
    if (data.taskSlug !== SCHEDULE_PUBLISH_TASK) {
      return data;
    }
    if (operation === "create") {
      await refuseUnlessTheSchedulerMayPublish(req, scheduleInputOf(data.input));
    }
    return { ...data, queue };
  };

const refuseCancellingOthersSchedules: CollectionBeforeDeleteHook = async ({
  collection,
  id,
  req,
}) => {
  if (!req.user) {
    return;
  }
  const job = await system(
    req,
    "read the job a user is cancelling, to check their right on its document",
    [collection.slug]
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

export function overrideJobs(jobsConfig: JobsConfig | undefined, queue: string): JobsConfig {
  const existingJobsCollectionOverrides = jobsConfig?.jobsCollectionOverrides;

  return {
    ...jobsConfig,
    runHooks: true,
    jobsCollectionOverrides: ({ defaultJobsCollection }) => {
      const baseJobsCollection = existingJobsCollectionOverrides
        ? existingJobsCollectionOverrides({ defaultJobsCollection })
        : defaultJobsCollection;

      return {
        ...baseJobsCollection,
        hooks: {
          ...baseJobsCollection.hooks,
          beforeChange: [
            ...(baseJobsCollection.hooks?.beforeChange ?? []),
            routeAndCheckSchedules(queue),
          ],
          beforeDelete: [
            ...(baseJobsCollection.hooks?.beforeDelete ?? []),
            refuseCancellingOthersSchedules,
          ],
        },
      };
    },
  };
}
