import type { DocumentId, LocaleCode } from "./primitives.js";

export type CollectionStatusEntry = {
  status: "pending" | "running" | "completed" | "failed" | "abandoned";
  collection_id: DocumentId;
  target_lng: LocaleCode;
};

/**
 * Every live run of the collection plus the runs failed inside the last `failed_window_ms`, only
 * on documents the caller may read.
 */
export type CollectionStatus = {
  failed_window_ms: number;
  docs: readonly CollectionStatusEntry[];
};
