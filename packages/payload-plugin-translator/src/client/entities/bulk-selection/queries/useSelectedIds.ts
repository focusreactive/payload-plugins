import type { CollectionSlug, DocumentId } from "../../../../types/wire/primitives";
import { useBulkSelection } from "./useBulkSelection";

export function useSelectedIds(collection: CollectionSlug): ReadonlySet<DocumentId> | undefined {
  const { data } = useBulkSelection(collection);
  return data === undefined ? undefined : new Set(data.map(({ id }) => id));
}
