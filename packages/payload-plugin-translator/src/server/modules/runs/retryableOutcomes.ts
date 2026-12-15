import type { RunOutcome } from "./RunRecord.types.js";

const REOPENED_BY_A_RETRY: Record<RunOutcome, boolean> = {
  failed: true,
  abandoned: true,
  delivered: false,
  cancelled: false,
};

export const RETRYABLE_OUTCOMES = (Object.keys(REOPENED_BY_A_RETRY) as RunOutcome[]).filter(
  (outcome) => REOPENED_BY_A_RETRY[outcome]
);

export function isRetryable(outcome: RunOutcome | null): boolean {
  return outcome !== null && REOPENED_BY_A_RETRY[outcome];
}
