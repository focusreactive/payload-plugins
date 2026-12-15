import { useMutation } from "@tanstack/react-query";

import type { CancelResponse } from "../../../../types/wire/ActionBodies";
import type { CancelRunsRequest } from "../model/TranslationRepository";
import { useTranslationRepository } from "../api/TranslationRepositoryContext";
import { useRefreshTranslation } from "../queries/useRefreshTranslation";

export function useCancelTranslations() {
  const repository = useTranslationRepository();
  const refresh = useRefreshTranslation();

  return useMutation({
    mutationFn: (request: CancelRunsRequest): Promise<CancelResponse> => repository.cancel(request),
    onSettled: () => refresh(),
  });
}
