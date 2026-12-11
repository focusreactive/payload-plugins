import { useMutation } from "@tanstack/react-query";

import type { FieldTranslationResult } from "../../../../types/wire/field-translation.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import { useTranslationRepository } from "../api/TranslationRepositoryContext.js";
import type { DocumentAddress } from "../model/DocumentAddress.types.js";
import { useRefreshTranslation } from "../queries/useRefreshTranslation.js";

type Variables = {
  document: DocumentAddress;
  fieldPath: string;
  targetLng: LocaleCode;
};

/**
 * Translates one field synchronously. Nothing is persisted: the caller writes the result into
 * form state.
 */
export function useTranslateField() {
  const repository = useTranslationRepository();
  const refresh = useRefreshTranslation();

  return useMutation({
    mutationFn: ({ document, fieldPath, targetLng }: Variables): Promise<FieldTranslationResult> =>
      repository.translateField(document, { field_path: fieldPath, target_lng: targetLng }),
    onSettled: () => refresh(),
  });
}
