import type {
  CollectionStatus,
  CollectionStatusEntry,
} from "../../../../types/wire/CollectionStatus.js";
import type { DocumentId } from "../../../../types/wire/primitives.js";

const isLive = ({ status }: CollectionStatusEntry): boolean => {
  return status === "pending" || status === "running";
};

export function liveIdsOf(status: CollectionStatus | undefined): ReadonlySet<DocumentId> {
  const live = (status?.docs ?? []).filter(isLive);
  return new Set(live.map(({ collection_id }) => collection_id));
}
