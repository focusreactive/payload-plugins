import type { CollectionSlug } from "../../../../types/wire/primitives";
import { useQuery } from "@tanstack/react-query";

import { useBulkSelectionContext } from "../api/BulkSelectionContext";
import { bulkSelectionKeys } from "./bulkSelectionKeys";

/**
 * Reads storage only after mount, so the server's HTML and the first client frame agree.
 */
export function useBulkSelection(collection: CollectionSlug) {
  const { repository, userId } = useBulkSelectionContext();
  return useQuery({
    queryKey: bulkSelectionKeys.of(userId, collection),
    queryFn: () => repository.read(collection),
    staleTime: Number.POSITIVE_INFINITY,
  });
}
