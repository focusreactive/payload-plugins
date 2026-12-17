import { skipToken, useQuery } from "@tanstack/react-query";

import { useTranslationRepository } from "../api/TranslationRepositoryContext";
import type { ListStateRequest } from "../model/TranslationRepository";
import { pollWhileRunning } from "./polling";
import { translationKeys } from "./translationKeys";

/** One request for the whole page; a page with no ids sends none. */
export function useListTranslationState({ collection, ids }: ListStateRequest) {
  const repository = useTranslationRepository();
  return useQuery({
    queryKey: translationKeys.list(collection, ids.join(",")),
    queryFn: ids.length === 0 ? skipToken : () => repository.getListState({ collection, ids }),
    refetchInterval: ({ state }) =>
      pollWhileRunning(state.data?.docs.flatMap(({ locales }) => locales) ?? []),
    refetchOnWindowFocus: "always",
  });
}
