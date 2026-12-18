import { useQueryClient } from "@tanstack/react-query";

import { translationKeys, type TranslationKey } from "./translationKeys";

type RefreshTranslation = (scope?: TranslationKey) => Promise<void>;

/** Marks the translation reads under `scope` (every one by default) stale and refetches those on screen. */
export function useRefreshTranslation(): RefreshTranslation {
  const queryClient = useQueryClient();
  return (scope = translationKeys.all) => queryClient.invalidateQueries({ queryKey: scope });
}
