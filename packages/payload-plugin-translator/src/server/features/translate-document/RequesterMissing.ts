import { TranslatorError } from "../../../core/errors/index.js";
import { markFailureReason } from "../../../core/domain/translation-providers/failureReason.js";

/**
 * The job names no requester, or one that no longer resolves to a user of the admin collection.
 * `mustPropagate` is `false` even though a Payload lookup may have failed: the lookup runs outside
 * the caller's transaction, so nothing of theirs was rolled back.
 */
export class RequesterMissing extends TranslatorError {
  readonly mustPropagate = false;

  constructor(userId: unknown, userCollection: unknown) {
    super(
      markFailureReason(
        "requester-missing",
        userId == null
          ? "the translation names no requesting user, so there are no rights to act with"
          : `the requester (${String(userId)} in "${String(userCollection)}") could not be looked up`
      )
    );
  }
}
