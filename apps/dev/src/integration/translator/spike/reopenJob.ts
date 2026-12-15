import type { Payload, Where } from "payload";

import { JOBS } from "./probe";
import { WORKFLOW, type JobRow } from "./world";

export type ReopenAnswer =
  | "reopened"
  | "already_open"
  | "already_running"
  | "already_completed"
  | "not_found"
  | "still_stopped";

export type JobState = "not_found" | "completed" | "running" | "open" | "stopped";

export type ReopenSeams = {
  beforeWrite?: (job: JobRow) => Promise<void>;
  betweenWrites?: () => Promise<void>;
};

export type WriteStrategy = "local-api" | "local-api-minimal" | "db-columns";

export type ReopenOptions = {
  onlyIfStopped: boolean;
  strategy?: WriteStrategy;
  seams?: ReopenSeams;
};

export type WriteTrace = { matched: boolean; hasErrorAfter: boolean | null };

export type Reopened = { answer: ReopenAnswer; writes: WriteTrace[] };

export function jobStateOf(job: JobRow | undefined): JobState {
  if (!job) return "not_found";
  if (job.completedAt) return "completed";
  if (job.processing) return "running";
  return job.hasError ? "stopped" : "open";
}

const ANSWER_FOR: Record<Exclude<JobState, "stopped">, ReopenAnswer> = {
  not_found: "not_found",
  completed: "already_completed",
  running: "already_running",
  open: "already_open",
};

export function answerFor(state: JobState): ReopenAnswer {
  return state === "stopped" ? "still_stopped" : ANSWER_FOR[state];
}

const OPEN_AGAIN = { processing: false, hasError: false, error: null, waitUntil: null };
const OPEN_AGAIN_MINIMAL = { hasError: false, error: null };
const OPEN_AGAIN_COLUMNS = { hasError: false, error: null, waitUntil: null };

function stoppedWhere(id: string | number, onlyIfStopped: boolean): Where {
  if (!onlyIfStopped) return { id: { equals: id } };
  return {
    and: [
      { id: { equals: id } },
      { hasError: { equals: true } },
      { processing: { equals: false } },
    ],
  };
}

async function writtenRows(
  payload: Payload,
  where: Where,
  strategy: WriteStrategy
): Promise<JobRow[]> {
  if (strategy === "db-columns") {
    const rows = await payload.db.updateJobs({
      req: {},
      where,
      data: OPEN_AGAIN_COLUMNS,
      returning: true,
    });
    return (rows ?? []) as unknown as JobRow[];
  }
  const result = await payload.update({
    req: {},
    collection: JOBS,
    depth: 0,
    where,
    data: strategy === "local-api" ? OPEN_AGAIN : OPEN_AGAIN_MINIMAL,
  });
  return result.docs as unknown as JobRow[];
}

async function writeOpen(
  payload: Payload,
  id: string | number,
  options: ReopenOptions
): Promise<WriteTrace> {
  const where = stoppedWhere(id, options.onlyIfStopped);
  const written = await writtenRows(payload, where, options.strategy ?? "local-api");
  const [row] = written;
  return { matched: row !== undefined, hasErrorAfter: row ? Boolean(row.hasError) : null };
}

export async function readJob(payload: Payload, id: string | number): Promise<JobRow | undefined> {
  const found = await payload.find({
    req: {},
    collection: JOBS,
    depth: 0,
    pagination: false,
    where: { and: [{ workflowSlug: { equals: WORKFLOW } }, { id: { equals: id } }] },
  });
  return found.docs[0] as unknown as JobRow | undefined;
}

async function classifiedAgain(
  payload: Payload,
  job: JobRow,
  writes: WriteTrace[]
): Promise<Reopened> {
  return { answer: answerFor(jobStateOf(await readJob(payload, job.id))), writes };
}

export async function reopenJob(
  payload: Payload,
  job: JobRow,
  options: ReopenOptions
): Promise<Reopened> {
  const writes: WriteTrace[] = [];
  await options.seams?.beforeWrite?.(job);

  const first = await writeOpen(payload, job.id, options);
  writes.push(first);
  if (!first.matched) return await classifiedAgain(payload, job, writes);
  if (!first.hasErrorAfter) return { answer: "reopened", writes };

  await options.seams?.betweenWrites?.();
  const second = await writeOpen(payload, job.id, options);
  writes.push(second);
  if (!second.matched) return await classifiedAgain(payload, job, writes);
  return { answer: second.hasErrorAfter ? "still_stopped" : "reopened", writes };
}
