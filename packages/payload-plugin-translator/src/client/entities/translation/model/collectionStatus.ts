import type {
  CollectionStatus,
  CollectionStatusEntry,
} from "../../../../types/wire/CollectionStatus.js";
import type { CollectionRuns } from "./CollectionRuns.types.js";
import type { DocumentId } from "../../../../types/wire/primitives.js";

const isLive = ({ status }: CollectionStatusEntry): boolean => {
  return status === "pending" || status === "running";
};

export function liveIdsOf(status: CollectionStatus): ReadonlySet<DocumentId> {
  const live = status.docs.filter(isLive);
  return new Set(live.map(({ collection_id }) => collection_id));
}

export function collectionRunsOf(status: CollectionStatus): CollectionRuns {
  const liveIds = liveIdsOf(status);
  const running = new Set(
    status.docs
      .filter((entry) => entry.status === "running")
      .map(({ collection_id }) => collection_id)
  );
  return {
    queued: liveIds.size - running.size,
    translating: running.size,
    liveIds,
    failed: status.retry?.documents ?? 0,
  };
}
