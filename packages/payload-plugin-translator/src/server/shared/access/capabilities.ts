import type { TranslatorAction } from "../../../types/TranslatorAction.js";
import type { TranslatorCapability } from "../../../types/TranslatorAccess.types.js";

const PRESENT: Record<TranslatorCapability, true> = {
  translate: true,
  translateInBulk: true,
  publish: true,
  manageJobs: true,
};

export const EVERY_CAPABILITY = Object.keys(PRESENT) as readonly TranslatorCapability[];

/**
 * `publish` and `manageJobs` are absent on purpose: neither is decided by which route was called.
 * `publish` depends on whether the request asked for it, and is asked where the body is parsed;
 * `manageJobs` depends on who queued the run being acted on, and is asked where runs are split by
 * whether the caller may act on each.
 */
const ASKED_BY: Record<TranslatorAction, TranslatorCapability> = {
  enqueue: "translate",
  "enqueue-list": "translateInBulk",
  run: "translate",
  cancel: "translate",
  "document-status": "translate",
  "collection-status": "translate",
  "document-staleness": "translate",
  "dismiss-staleness": "translate",
  "translate-field": "translate",
};

export function capabilityOf(action: TranslatorAction): TranslatorCapability {
  return ASKED_BY[action];
}
