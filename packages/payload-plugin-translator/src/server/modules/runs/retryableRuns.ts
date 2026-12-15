import { newestRun } from "./newestRun.js";
import type { RunRecord } from "./RunRecord.types.js";
import { isRetryable } from "./retryableOutcomes.js";
import type { RetryVerdict } from "./retryableRuns.types.js";

const isLive = (row: RunRecord): boolean => {
  return row.settledAt === null;
};

export function retryableRuns(rows: readonly RunRecord[]): RetryVerdict {
  if (rows.some(isLive)) return { verdict: "live" };

  const newest = newestRun(rows);
  if (newest.some((row) => row.outcome === "cancelled")) return { verdict: "not_retryable" };

  const failed = newest.find((row) => isRetryable(row.outcome));
  if (failed === undefined) return { verdict: "not_retryable" };
  return { verdict: "retry", handle: failed.handle };
}
