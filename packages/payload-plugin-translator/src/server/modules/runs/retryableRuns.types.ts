import type { RunHandle } from "../task-runner/types.js";

export type RetryVerdict =
  | { verdict: "retry"; handle: RunHandle }
  | { verdict: "live" }
  | { verdict: "not_retryable" };
