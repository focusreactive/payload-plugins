import {
  type UserFacingFailureReason,
  readFailureReason,
} from "../../../core/errors/failureReason.js";

/** Re-authored here, never taken from the error: only text this file owns is free of vendor detail. */
const REASON_TEXT: Record<UserFacingFailureReason, string> = {
  "rate-limited":
    "The translation service is receiving too many requests right now. Wait a few minutes and try again.",
  "key-rejected":
    "The translation service did not accept the sign-in details it was given. Ask a developer to check them.",
  "service-error": "The translation service had a problem on its side. Try again in a few minutes.",
  "service-timed-out": "The translation service took too long to answer. Try again in a moment.",
  "schema-rejected":
    "The translation service could not handle the structure of this document. Ask a developer to look into it.",
  "model-no-structured-output":
    "The chosen translation model cannot answer in the form the plugin needs. Ask a developer to choose another model.",
  "model-unavailable":
    "The translation model this project is set to use is not available. Ask a developer to choose a model that can be used.",
  "translation-not-configured":
    "Translation is not set up yet. Ask a developer to finish the setup.",
  "permission-denied":
    "This translation was not saved because the person who requested it is not allowed to edit the target document. Ask an administrator to check their permissions.",
  "source-unreadable":
    "This translation did not run because the person who requested it is not allowed to read the source document. Ask an administrator to check their permissions.",
  "requester-missing":
    "This translation was not saved because the person who requested it no longer has an account. Ask an administrator to start it again.",
  "permission-check-failed":
    "This translation was not saved because the permissions of the target document could not be checked. If a save started it, that save was undone. Ask a developer to look into it.",
  "service-no-answer": "The translation service did not respond. Try again in a moment.",
  "service-unreachable":
    "The translation service could not be reached. Check the connection and try again.",
  "translation-damaged": "The translation came back damaged and was not saved. Try again.",
  "translation-incomplete": "The translation came back incomplete and was not saved. Try again.",
};

export const GENERIC_TRANSLATION_ERROR =
  "The translation did not finish because of an unexpected problem. Try again in a moment, and if it keeps failing, ask a developer to look into it.";

export function reasonText(reason: UserFacingFailureReason | null): string {
  return reason === null ? GENERIC_TRANSLATION_ERROR : REASON_TEXT[reason];
}

export function failureReasonText(message?: string): string | null {
  const reason = message === undefined ? null : readFailureReason(message);
  return reason === null ? null : reasonText(reason);
}

const DEBUG_ENVS = new Set(["development", "test"]);

/**
 * Collapse a server-side error message to something safe to send to the browser.
 *
 * Provider/runtime errors (e.g. `401 Incorrect API key provided: sk-proj-…`) leak implementation
 * detail — and sometimes secrets — so the client must not see them in production. The full error
 * still lives in the run record and server logs for debugging. Fail-safe: outside
 * `development`/`test` (including an unset `NODE_ENV`) the raw message never leaves this function.
 * A message carrying a failure reason is answered from this file's own catalogue instead, in every
 * environment, and its tail is never shown.
 *
 * @param message - The raw server-side error message, if any.
 * @returns The raw message in a debug environment, otherwise the generic text or a reason's copy.
 */
export function toClientErrorMessage(message?: string): string {
  const text = failureReasonText(message);
  if (text !== null) return text;

  if (DEBUG_ENVS.has(process.env.NODE_ENV)) {
    return message?.trim() || GENERIC_TRANSLATION_ERROR;
  }
  return GENERIC_TRANSLATION_ERROR;
}
