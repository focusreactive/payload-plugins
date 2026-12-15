import type { Payload } from "payload";

import { JOBS } from "./probe";
import { answerFor, jobStateOf, reopenJob, type ReopenAnswer, type ReopenSeams } from "./reopenJob";
import { inBatches, WORKFLOW, type JobRow } from "./world";

const FIND_CHUNK = 100;

export type ReopenedHandle = { handle: string; answer: ReopenAnswer; ms: number | null };

export type ReopenJobsOptions = {
  onlyIfStopped: boolean;
  concurrency: number;
  seams?: ReopenSeams;
};

async function findOwnJobs(
  payload: Payload,
  handles: readonly string[]
): Promise<Map<string, JobRow>> {
  const found = await payload.find({
    req: {},
    collection: JOBS,
    depth: 0,
    pagination: false,
    where: {
      and: [{ workflowSlug: { equals: WORKFLOW } }, { "input.handle": { in: [...handles] } }],
    },
  });
  const jobs = found.docs as unknown as JobRow[];
  return new Map(
    jobs.flatMap((job) => (job.input?.handle ? [[job.input.handle, job] as const] : []))
  );
}

async function reopenFound(
  payload: Payload,
  handle: string,
  job: JobRow | undefined,
  options: ReopenJobsOptions
): Promise<ReopenedHandle> {
  const state = jobStateOf(job);
  if (state !== "stopped" || !job) return { handle, answer: answerFor(state), ms: null };
  const started = performance.now();
  const { answer } = await reopenJob(payload, job, options);
  return { handle, answer, ms: performance.now() - started };
}

export async function reopenJobs(
  payload: Payload,
  handles: readonly string[],
  options: ReopenJobsOptions
): Promise<ReopenedHandle[]> {
  const answered: ReopenedHandle[] = [];
  for (let start = 0; start < handles.length; start += FIND_CHUNK) {
    const chunk = handles.slice(start, start + FIND_CHUNK);
    const jobs = await findOwnJobs(payload, chunk);
    answered.push(
      ...(await inBatches(chunk, options.concurrency, (handle) => {
        return reopenFound(payload, handle, jobs.get(handle), options);
      }))
    );
  }
  return answered;
}
