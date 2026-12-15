import { TranslatorError } from "../../../../../../core/errors/index.js";

/**
 * `mustPropagate` is `false` though a Payload write failed: the write carries no `req`, so it runs
 * outside the caller's transaction and rolls nothing back.
 */
export class JobReopenFailed extends TranslatorError {
  readonly mustPropagate = false;

  constructor(jobId: string | number, errors: unknown[]) {
    super(`Payload could not reopen job ${jobId}`, { cause: errors });
  }
}
