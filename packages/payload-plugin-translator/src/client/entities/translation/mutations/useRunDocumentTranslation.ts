import { useMutation } from "@tanstack/react-query";

import type { DocumentAddress } from "../model/DocumentAddress.types";
import { useTranslationRepository } from "../api/TranslationRepositoryContext";
import { useRefreshTranslation } from "../queries/useRefreshTranslation";

type Variables = { document: DocumentAddress };

export function useRunDocumentTranslation() {
  const repository = useTranslationRepository();
  const refresh = useRefreshTranslation();

  return useMutation({
    mutationFn: ({ document }: Variables): Promise<void> => repository.runNow(document),
    onSettled: () => refresh(),
  });
}
