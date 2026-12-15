import type { CollectionSlug } from "../../../../types/wire/primitives";
import { useQuery } from "@tanstack/react-query";

import { useTranslationRepository } from "../api/TranslationRepositoryContext";
import { collectionRunsOf, liveIdsOf } from "../model/collectionStatus";
import { POLL_INTERVAL_MS } from "./polling";
import { translationKeys } from "./translationKeys";

export function useCollectionRuns(collection: CollectionSlug) {
  const repository = useTranslationRepository();
  return useQuery({
    queryKey: translationKeys.collection(collection),
    queryFn: () => repository.getCollectionStatus(collection),
    select: collectionRunsOf,
    refetchInterval: ({ state }) => {
      return state.data !== undefined && liveIdsOf(state.data).size > 0 ? POLL_INTERVAL_MS : false;
    },
  });
}
