import { TranslatorError } from "../../../../../../core/errors/index.js";

/**
 * `mustPropagate` is `false` though a Payload write failed: whoever puts jobs back answers it for that
 * one job and goes on, and a caller holding a transaction learns of it from that answer.
 */
export class JobReopenFailed extends TranslatorError {
  readonly mustPropagate = false;

  constructor(jobId: string | number, errors: unknown[]) {
    super(`Payload could not reopen job ${jobId}`, { cause: errors });
  }
}
