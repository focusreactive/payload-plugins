import { newestRun } from "./newestRun";
import type { RunRecord } from "./RunRecord.types";
import { isRetryable } from "./retryableOutcomes";
import type { RetryVerdict } from "./retryableRuns.types";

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
