import { type PayloadRequest, commitTransaction, initTransaction, killTransaction } from "payload";

import type { RunResult } from "../../modules/task-runner/types.js";
import type { RequestScope } from "../../shared/payload/RequestScope.shapes.js";

import type { PutBack } from "./putBackOnTheQueue.types.js";

const COULD_NOT: RunResult = { success: false, error: "could_not_retry" };

function scopeOf({ transactionID }: PayloadRequest): RequestScope {
  const named = typeof transactionID === "string" || typeof transactionID === "number";
  return named ? { transactionID } : {};
}

async function putBack(
  { req, runner, runRecordStoreFactory, handles }: PutBack,
  scope: RequestScope
) {
  const store = runRecordStoreFactory(req.payload, scope);
  if (scope.transactionID === undefined) {
    await store.recordRequeued(handles);
    return await runner.retry(handles);
  }

  const results = await runner.retry(handles, scope);
  if (results.some((result) => !result.success && result.error === "could_not_retry")) {
    return undefined;
  }
  await store.recordRequeued(handles.filter((_, at) => results[at]?.success));
  return results;
}

/**
 * Puts these runs back on the queue and marks their record queued.
 *
 * With a transaction, job and record commit together, and any `could_not_retry` kills it: a failed
 * statement may have poisoned it. Without one, the record is written first; written after, it could
 * reset a run the queue had already started and failed again.
 */
export async function putBackOnTheQueue(put: PutBack): Promise<RunResult[]> {
  const { req, handles } = put;
  const opened = await initTransaction(req);
  try {
    const results = await putBack(put, scopeOf(req));
    if (results === undefined) {
      if (opened) await killTransaction(req);
      return handles.map(() => COULD_NOT);
    }
    if (opened) await commitTransaction(req);
    return results;
  } catch (error) {
    if (opened) await killTransaction(req);
    throw error;
  }
}
