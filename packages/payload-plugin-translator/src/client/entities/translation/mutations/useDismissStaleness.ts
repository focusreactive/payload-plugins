import { useMutation } from "@tanstack/react-query";

import type { LocaleCode } from "../../../../types/wire/primitives.js";
import { useTranslationRepository } from "../api/TranslationRepositoryContext.js";
import type { DocumentAddress } from "../model/DocumentAddress.types.js";
import { useRefreshTranslation } from "../queries/useRefreshTranslation.js";

type Variables = { document: DocumentAddress; target_lng: LocaleCode };

/**
 * The admin's "Keep the current translation" for one target locale.
 */
export function useDismissStaleness() {
  const repository = useTranslationRepository();
  const refresh = useRefreshTranslation();

  return useMutation({
    mutationFn: async ({ document, target_lng }: Variables): Promise<void> => {
      await repository.dismissStaleness(
        document.kind === "global"
          ? { global: document.global, target_lng }
          : { collection_slug: document.collection, collection_id: document.id, target_lng }
      );
    },
    onSettled: () => refresh(),
  });
}
