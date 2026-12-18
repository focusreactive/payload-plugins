import type { RunHandle } from "../task-runner/types";

export type RetryVerdict =
  | { verdict: "retry"; handle: RunHandle }
  | { verdict: "live" }
  | { verdict: "not_retryable" };
