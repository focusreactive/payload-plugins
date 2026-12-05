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
 * One depends on what the request asked for, the other on who queued the work, so both are asked
 * inside the handler that knows.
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
