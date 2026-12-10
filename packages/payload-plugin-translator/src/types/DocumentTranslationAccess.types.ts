import type { TranslatorGate } from "./TranslatorAccess.types.js";

/**
 * The three rights the document-translation module asks, answered where the module is listed:
 * `documentTranslation({ access })`. All three are required and none has a default, so a host
 * decides each one rather than inheriting it from a later release.
 *
 * A right is asked when the request is made, not when queued work runs.
 *
 * @since 2.0.0
 */
export type DocumentTranslationAccess = {
  /**
   * Queueing a list of documents. Asked by `enqueue-list`, the bulk dashboard, and a cancel that
   * covers a whole selection.
   */
  translateInBulk: TranslatorGate;
  /**
   * Publishing what a run saved. Asked only when an enqueue asks to publish on translation.
   */
  publish: TranslatorGate;
  /**
   * Cancelling or starting work someone else queued; a caller's own work needs only `translate`.
   */
  manageJobs: TranslatorGate;
};
