import type { Payload } from "payload";

import type { RunResult } from "../types.js";
import { chunksOf } from "../../../shared/utils/chunksOf.js";
import type { RequestScope } from "../../../shared/payload/RequestScope.shapes.js";
import { type JobVerdict, reopenVerdict } from "./model/index.js";
import {
  type PayloadJob,
  findOwnJobs,
  ofHandles,
  ownJobs,
  pointerOf,
  reopenJob,
} from "./store/index.js";

const READ_CHUNK = 100;
const WRITES_AT_ONCE = 10;

const RESULT_OF: Record<JobVerdict, RunResult> = {
  not_found: { success: false, error: "not_found" },
  already_completed: { success: false, error: "already_completed" },
  already_running: { success: false, error: "already_running" },
  already_open: { success: true },
  stopped: { success: false, error: "could_not_retry" },
};

type Found = { handle: string; job: PayloadJob };
type Putting = { payload: Payload; workflowName: string; scope: RequestScope };
type AfterChunk = "next" | "stop";

const inTransaction = ({ scope }: Putting): boolean => {
  return scope.transactionID !== undefined;
};

async function reopenOne(
  { payload, workflowName, scope }: Putting,
  { handle, job }: Found
): Promise<RunResult> {
  try {
    const result = await reopenJob(
      payload,
      { id: job.id, own: ownJobs(workflowName) },
      { onlyIfStopped: true, scope }
    );
    if (result.answer === "reopened") return { success: true };
    if (result.answer === "gone") return RESULT_OF.not_found;
    if (result.answer === "still-stopped") return RESULT_OF.stopped;
    return RESULT_OF[reopenVerdict(result.job)];
  } catch (err) {
    payload.logger?.error?.({ err, handle, msg: "[translator] putting a job back failed" });
    return RESULT_OF.stopped;
  }
}

async function reopenEach(
  putting: Putting,
  stopped: readonly Found[],
  results: Map<string, RunResult>
): Promise<AfterChunk> {
  if (!inTransaction(putting)) {
    for (const batch of chunksOf(stopped, WRITES_AT_ONCE)) {
      await Promise.all(
        batch.map(async (found) => {
          results.set(found.handle, await reopenOne(putting, found));
        })
      );
    }
    return "next";
  }
  for (const found of stopped) {
    const result = await reopenOne(putting, found);
    results.set(found.handle, result);
    if (!result.success && result.error === "could_not_retry") return "stop";
  }
  return "next";
}

async function resultsOfChunk(
  putting: Putting,
  handles: readonly string[],
  results: Map<string, RunResult>
): Promise<AfterChunk> {
  const { payload, workflowName, scope } = putting;
  let jobs: PayloadJob[];
  try {
    jobs = await findOwnJobs(payload, workflowName, ofHandles(handles), scope);
  } catch (err) {
    payload.logger?.error?.({ err, handles, msg: "[translator] reading jobs to put back failed" });
    for (const handle of handles) results.set(handle, RESULT_OF.stopped);
    return inTransaction(putting) ? "stop" : "next";
  }

  const byHandle = new Map<string, PayloadJob>();
  for (const job of jobs) {
    const pointer = pointerOf(job);
    if (pointer) byHandle.set(pointer.handle, job);
  }

  const stopped: Found[] = [];
  for (const handle of handles) {
    const job = byHandle.get(handle);
    const verdict = reopenVerdict(job);
    if (job && verdict === "stopped") stopped.push({ handle, job });
    else results.set(handle, RESULT_OF[verdict]);
  }

  return await reopenEach(putting, stopped, results);
}

/**
 * In a transaction, jobs are written one at a time and the call stops at the first that could not be
 * put back: a failed write may have ended the transaction, and a write sent after it would commit on
 * its own. Every handle not reached answers `could_not_retry`.
 */
export async function retryJobs(
  payload: Payload,
  workflowName: string,
  handles: readonly string[],
  scope: RequestScope = {}
): Promise<RunResult[]> {
  const results = new Map<string, RunResult>();
  for (const chunk of chunksOf([...new Set(handles)], READ_CHUNK)) {
    const after = await resultsOfChunk({ payload, workflowName, scope }, chunk, results);
    if (after === "stop") break;
  }
  return handles.map((handle) => results.get(handle) ?? RESULT_OF.stopped);
}
