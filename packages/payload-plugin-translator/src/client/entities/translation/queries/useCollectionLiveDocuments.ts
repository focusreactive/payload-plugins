import type { CollectionSlug } from "../../../../types/wire/primitives.js";
import { useQuery } from "@tanstack/react-query";

import { useTranslationRepository } from "../api/TranslationRepositoryContext.js";
import { liveIdsOf } from "../model/collectionStatus.js";
import { POLL_INTERVAL_MS } from "./polling.js";
import { translationKeys } from "./translationKeys.js";

export function useCollectionLiveDocuments(collection: CollectionSlug) {
  const repository = useTranslationRepository();
  return useQuery({
    queryKey: translationKeys.collection(collection),
    queryFn: () => repository.getCollectionStatus(collection),
    select: liveIdsOf,
    refetchInterval: ({ state }) => {
      return state.data !== undefined && liveIdsOf(state.data).size > 0 ? POLL_INTERVAL_MS : false;
    },
  });
}
