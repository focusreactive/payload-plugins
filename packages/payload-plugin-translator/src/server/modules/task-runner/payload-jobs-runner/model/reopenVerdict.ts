import type { PayloadJob } from "../store/index.js";

import type { JobVerdict } from "./reopenVerdict.types.js";

export function reopenVerdict(job: PayloadJob | undefined): JobVerdict {
  if (job === undefined) return "not_found";
  if (job.completedAt) return "already_completed";
  if (job.processing) return "already_running";
  return job.hasError === true ? "stopped" : "already_open";
}
