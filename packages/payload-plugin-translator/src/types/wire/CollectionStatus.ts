import type { DocumentId, LocaleCode } from "./primitives.js";

export type CollectionStatusEntry = {
  status: "pending" | "running" | "completed" | "failed" | "abandoned";
  collection_id: DocumentId;
  target_lng: LocaleCode;
};

/**
 * Every live run of the collection plus the runs failed or abandoned inside the last
 * `failed_window_ms`, only on documents the caller may read.
 */
export type CollectionStatus = {
  failed_window_ms: number;
  docs: readonly CollectionStatusEntry[];
  /**
   * The documents "Retry failed" would put back on the queue; past the request limit that takes more
   * than one click. Present only when the runner can retry and the caller may translate in bulk.
   *
   * @since 2.2.0
   */
  retry?: { documents: number };
};
