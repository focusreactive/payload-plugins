import { TranslatorError } from "../../../core/errors/index.js";
import { markFailureReason } from "../../../core/domain/translation-providers/failureReason.js";

export class RequesterMissing extends TranslatorError {
  // The requester lookup runs outside the caller's transaction, so nothing of theirs rolled back.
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
