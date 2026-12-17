import { useMutation } from "@tanstack/react-query";

import type { CollectionRetryResponse } from "../../../../types/wire/ActionBodies";
import type { CollectionSlug } from "../../../../types/wire/primitives";
import { useTranslationRepository } from "../api/TranslationRepositoryContext";
import { useRefreshTranslation } from "../queries/useRefreshTranslation";

export function useRetryCollectionTranslations() {
  const repository = useTranslationRepository();
  const refresh = useRefreshTranslation();

  return useMutation({
    mutationFn: (collection: CollectionSlug): Promise<CollectionRetryResponse> =>
      repository.retryCollection(collection),
    onSettled: () => refresh(),
  });
}
