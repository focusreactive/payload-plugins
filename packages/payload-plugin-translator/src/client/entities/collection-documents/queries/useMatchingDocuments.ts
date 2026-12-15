import { useQuery } from "@tanstack/react-query";

import type { ViewDocumentsQuery } from "../../../../types/wire/ViewDocuments";
import { useCollectionDocumentsRepository } from "../api/CollectionDocumentsContext";
import { matchingKey } from "./collectionDocumentsKeys";

export function useMatchingDocuments(
  collection: string,
  query: ViewDocumentsQuery,
  enabled: boolean
) {
  const repository = useCollectionDocumentsRepository();
  return useQuery({
    queryKey: matchingKey(collection, query),
    queryFn: ({ signal }) => repository.matching({ collection, query, signal }),
    enabled,
  });
}
