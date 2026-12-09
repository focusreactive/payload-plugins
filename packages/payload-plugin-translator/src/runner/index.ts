/**
 * What writing a `TaskRunnerProvider` needs beyond the root entry point.
 */
export type {
  RunnerCapabilities,
  TaskRunner,
  TaskRunnerContext,
} from "../server/modules/task-runner/index.js";
export type {
  EnqueueAssignment,
  RunRef,
  RunResult,
  TaskEvent,
} from "../server/modules/task-runner/types.js";
export type { AuthorisedHandle, AuthorisedWork } from "../server/shared/access/authorised.js";
export type { RequestScope } from "../server/shared/payload/RequestScope.shapes.js";
