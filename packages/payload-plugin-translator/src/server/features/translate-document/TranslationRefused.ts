import { TranslatorError } from "../../../core/errors/index.js";
import { markFailureReason } from "../../../core/domain/translation-providers/failureReason.js";

/**
 * `toClientErrorMessage` collapses an unrecognised message to generic text outside development, so a
 * refusal built without `markFailureReason` reaches the panel looking like a provider outage.
 */
export class TranslationRefused extends TranslatorError {
  readonly mustPropagate = false;

  constructor(collection?: string, targetLocale?: string) {
    super(
      markFailureReason(
        "permission-denied",
        collection === undefined
          ? "the requesting user no longer holds the translator capabilities this translation needs"
          : `the requesting user may not write "${collection}" in locale "${targetLocale}"`
      )
    );
  }
}
