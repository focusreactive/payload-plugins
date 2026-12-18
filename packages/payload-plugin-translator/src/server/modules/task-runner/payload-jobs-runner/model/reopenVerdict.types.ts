export type JobVerdict =
  | "not_found"
  | "already_completed"
  | "already_running"
  | "already_open"
  | "stopped";
