import { useMutation } from "@tanstack/react-query";

import type { CancelResponse } from "../../../../types/wire/ActionBodies.js";
import type { CancelRunsRequest } from "../model/TranslationRepository.js";
import { useTranslationRepository } from "../api/TranslationRepositoryContext.js";
import { useRefreshTranslation } from "../queries/useRefreshTranslation.js";

export function useCancelTranslations() {
  const repository = useTranslationRepository();
  const refresh = useRefreshTranslation();

  return useMutation({
    mutationFn: (request: CancelRunsRequest): Promise<CancelResponse> => repository.cancel(request),
    onSettled: () => refresh(),
  });
}
