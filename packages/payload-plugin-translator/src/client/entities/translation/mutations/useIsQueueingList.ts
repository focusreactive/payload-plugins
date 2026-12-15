import { useIsMutating } from "@tanstack/react-query";

import { translationKeys } from "../queries/translationKeys";

export function useIsQueueingList(): boolean {
  return useIsMutating({ mutationKey: translationKeys.enqueueList }) > 0;
}
