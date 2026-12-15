import type { Where } from "payload";

import type { RequestScope } from "../../../../shared/payload/RequestScope.shapes.js";
import type { PayloadJob } from "./types.js";

export type OwnJobsWhere = Where;

export type OwnJob = {
  id: string | number;
  own: OwnJobsWhere;
};

export type ReopenOptions = {
  onlyIfStopped?: boolean;
  scope?: RequestScope;
};

/**
 * `moved`: a guarded write matched nothing and the job, read again, is no longer stopped.
 */
export type ReopenResult =
  | { answer: "reopened" }
  | { answer: "gone" }
  | { answer: "still-stopped" }
  | { answer: "moved"; job: PayloadJob };
