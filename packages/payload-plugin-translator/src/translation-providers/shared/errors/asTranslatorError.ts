import { TranslatorError, type ProviderFacts } from "../../../core/errors/index.js";
import {
  markFailureReason,
  type UserFacingFailureReason,
} from "../../../core/errors/failureReason.js";
import { TransportError } from "./TransportError.js";
import { readProviderFacts } from "./readProviderFacts.js";

const timedOutBeforeAnyReply = ({ status, timedOut }: ProviderFacts): boolean => {
  return status === undefined && timedOut === true;
};

type Classification = {
  reason: UserFacingFailureReason;
  when: (facts: ProviderFacts) => boolean;
};

const CLASSIFICATIONS: readonly Classification[] = [
  { reason: "rate-limited", when: ({ status }) => status === 429 },
  {
    reason: "service-error",
    when: ({ status }) => status !== undefined && status >= 500 && status <= 599,
  },
  { reason: "service-timed-out", when: timedOutBeforeAnyReply },
];

const DETAIL = "The provider's own error is on this error's `cause` property.";

const UNCLASSIFIED = `The translation request failed before a reply could be read. ${DETAIL}`;

/**
 * A value that is already one of ours passes through: re-wrapping would bury a specific cause under
 * a generic transport failure, and a pipeline bug would be relabelled as a provider outage.
 */
export function asTranslatorError(cause: unknown): TranslatorError {
  if (cause instanceof TranslatorError) return cause;

  const facts = readProviderFacts(cause);
  const match = CLASSIFICATIONS.find(({ when }) => when(facts));
  const message = match === undefined ? UNCLASSIFIED : markFailureReason(match.reason, DETAIL);

  return new TransportError(message, { cause, facts });
}
