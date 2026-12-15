import { TranslatorError } from "../../../errors/index.js";
import { markFailureReason } from "../../../errors/failureReason.js";
import type { UserFacingFailureReason } from "../../../errors/failureReason.js";
import type { TranslationFailureCode } from "../../../domain/translation-providers/index.js";

const REASON_FOR_CODE: Record<TranslationFailureCode, UserFacingFailureReason | null> = {
  "no-content": "service-no-answer",
  transport: null,
  "unparseable-reply": "translation-damaged",
  "key-set-mismatch": "translation-incomplete",
  config: null,
};

const DETAIL = "the provider's own error is on `cause`";

const messageFor = (code: TranslationFailureCode): string => {
  const reason = REASON_FOR_CODE[code];
  return reason === null ? `The provider failed; ${DETAIL}` : markFailureReason(reason, DETAIL);
};

export const isFailureCode = (value: unknown): value is TranslationFailureCode =>
  typeof value === "string" && Object.hasOwn(REASON_FOR_CODE, value);

/**
 * A provider's failure. Codes with a reason a person can act on carry it as a marker;
 * `transport` and `config` carry none and read as the generic failure text.
 *
 * The thrown error goes on `cause`, never into `message`: a vendor SDK error can carry an API key,
 * and this message is persisted to the run record and written to the server log. `code` is kept
 * because the README states every provider failure carries one, and `onFailed` hands a host the
 * live error.
 */
export class TranslationFailed extends TranslatorError {
  readonly mustPropagate = false;
  readonly code: TranslationFailureCode;

  constructor(code: TranslationFailureCode, cause: unknown) {
    super(messageFor(code), { cause });
    this.code = code;
  }
}
