import { toast } from "@payloadcms/ui";

import type { DocumentId } from "../../../../types/wire/primitives";
import { useCancelTranslations } from "../../../entities/translation/index";
import { plural } from "../../../shared/lib/text/plural";

function announceCancel(requested: number, refused: number): void {
  if (refused === 0) {
    toast.success(`${plural(requested, "document", "documents")} stopped.`);
    return;
  }
  const refusal = `${plural(refused, "document", "documents")} not stopped: you may not cancel runs another user queued.`;
  if (refused >= requested) {
    toast.error(refusal);
    return;
  }
  toast.warning(`${plural(requested - refused, "document", "documents")} stopped. ${refusal}`);
}

export function useCancelWithToast(collection: string) {
  const cancel = useCancelTranslations();
  return {
    busy: cancel.isPending,
    stop: (ids: readonly DocumentId[]) => {
      const [first, ...rest] = ids;
      if (first === undefined) return;
      cancel.mutate(
        { collection, ids: [first, ...rest] },
        {
          onSuccess: ({ refused }) => announceCancel(ids.length, refused.length),
          onError: (error) => toast.error(error.message),
        }
      );
    },
  };
}
