import type { PayloadRequest } from "payload";

import type { RunAssignment, RunHandle } from "../../modules/task-runner/types";

import type { AuthorisedHandle } from "./authorised";
import { authorisedHandles } from "./authorisedHandles";

/**
 * As `authorisedHandles`, but a run with no requester is refused whatever the caller holds:
 * there is nobody to run it as.
 */
export async function authorisedToStart(query: {
  req: PayloadRequest;
  mayManageJobs(req: PayloadRequest): Promise<boolean>;
  runs: readonly RunAssignment[];
}): Promise<{ authorised: AuthorisedHandle[]; refused: RunHandle[] }> {
  const { req, mayManageJobs, runs } = query;
  const named = runs.filter((run) => run.startedBy !== null);
  const nobodys = runs.filter((run) => run.startedBy === null);

  const { authorised, refused } = await authorisedHandles({ req, mayManageJobs, runs: named });
  return { authorised, refused: [...refused, ...nobodys.map((run) => run.handle)] };
}
