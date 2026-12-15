import type { Where } from "payload";

import { JOBS_COLLECTION } from "../config.js";
import { JobReopenFailed } from "./errors/JobReopenFailed.js";
import type { JobsStore } from "./JobsStore.shapes.js";
import type { OwnJob, ReopenOptions, ReopenResult } from "./reopenJob.types.js";
import type { PayloadJob } from "./types.js";

const OPEN = { processing: false, hasError: false, error: null, waitUntil: null };
const STOPPED_UNCLAIMED: Where[] = [
  { hasError: { equals: true } },
  { processing: { equals: false } },
];

function ownById(job: OwnJob): Where[] {
  return [job.own, { id: { equals: job.id } }];
}

function raisedByCancelHook(written: Record<string, unknown>): boolean {
  return written.hasError === true;
}

async function write(jobs: JobsStore, job: OwnJob, where: Where) {
  // security-allow local-api: clears the picker's own flags on a job of this plugin, narrowed by its own-jobs condition and id
  const { docs, errors } = await jobs.update({
    collection: JOBS_COLLECTION,
    depth: 0,
    where,
    data: OPEN,
  });
  if (errors.length > 0) {
    throw new JobReopenFailed(job.id, errors);
  }
  return docs[0];
}

async function openThroughCancelHook(
  jobs: JobsStore,
  job: OwnJob,
  where: Where
): Promise<"reopened" | "still-stopped" | "missed"> {
  const first = await write(jobs, job, where);
  if (!first) return "missed";
  if (!raisedByCancelHook(first)) return "reopened";
  const second = await write(jobs, job, where);
  if (!second) return "missed";
  return raisedByCancelHook(second) ? "still-stopped" : "reopened";
}

async function readBack(jobs: JobsStore, job: OwnJob): Promise<ReopenResult> {
  // security-allow local-api: reads one job of this plugin back, narrowed by its own-jobs condition and id
  const { docs } = await jobs.find({
    collection: JOBS_COLLECTION,
    depth: 0,
    pagination: false,
    where: { and: ownById(job) },
  });
  const [found] = docs as PayloadJob[];
  if (!found) return { answer: "gone" };
  const stopped = found.hasError === true && !found.processing && !found.completedAt;
  return stopped ? { answer: "still-stopped" } : { answer: "moved", job: found };
}

export async function reopenJob(
  jobs: JobsStore,
  job: OwnJob,
  { onlyIfStopped = false }: ReopenOptions = {}
): Promise<ReopenResult> {
  const where = { and: onlyIfStopped ? [...ownById(job), ...STOPPED_UNCLAIMED] : ownById(job) };
  const outcome = await openThroughCancelHook(jobs, job, where);
  if (outcome !== "missed") return { answer: outcome };
  return onlyIfStopped ? readBack(jobs, job) : { answer: "gone" };
}
