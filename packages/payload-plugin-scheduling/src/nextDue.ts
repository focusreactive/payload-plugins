import { createLocalReq, type Payload, type Where } from "payload";

import { project } from "@focus-reactive/payload-plugin-guard";

import { JOBS_COLLECTION } from "./constants";
import type { SchedulingSystem } from "./schedulingUser";

const now = () => new Date().toISOString();

const waitingIn = (queue: string): Where[] => [
  { queue: { equals: queue } },
  { completedAt: { exists: false } },
  { hasError: { not_equals: true } },
  { processing: { equals: false } },
];

const dueTimeOf = (waitUntil: unknown) => {
  const dueAt = new Date(waitUntil as string);
  return Number.isNaN(dueAt.getTime()) ? now() : dueAt.toISOString();
};

export const nextDueOf = async (
  system: SchedulingSystem,
  payload: Payload,
  queue: string
): Promise<string | null> => {
  const jobs = system(
    await createLocalReq({}, payload),
    "find when the next scheduled publish is due, so idle cron calls leave the database asleep"
  );
  const { totalDocs: dueNow } = await jobs.count({
    collection: JOBS_COLLECTION,
    where: { and: [...waitingIn(queue), { waitUntil: { exists: false } }] },
  });
  if (dueNow > 0) {
    return now();
  }
  const earliest = await jobs.find({
    collection: JOBS_COLLECTION,
    where: { and: [...waitingIn(queue), { waitUntil: { exists: true } }] },
    sort: "waitUntil",
    limit: 1,
    select: { waitUntil: true },
  });
  return project(earliest, ({ docs: [job] }) => (job ? dueTimeOf(job.waitUntil) : null));
};
