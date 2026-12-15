import { useMutation } from "@tanstack/react-query";

import type { CollectionRetryResponse } from "../../../../types/wire/ActionBodies.js";
import type { CollectionSlug } from "../../../../types/wire/primitives.js";
import { useTranslationRepository } from "../api/TranslationRepositoryContext.js";
import { useRefreshTranslation } from "../queries/useRefreshTranslation.js";

export function useRetryCollectionTranslations() {
  const repository = useTranslationRepository();
  const refresh = useRefreshTranslation();

  return useMutation({
    mutationFn: (collection: CollectionSlug): Promise<CollectionRetryResponse> =>
      repository.retryCollection(collection),
    onSettled: () => refresh(),
  });
}
