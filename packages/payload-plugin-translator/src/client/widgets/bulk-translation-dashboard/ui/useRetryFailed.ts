import { toast } from "@payloadcms/ui";

import { useRetryCollectionTranslations } from "../../../entities/translation/index";

type PutBack = { queued: number; skipped: number; more: boolean };

function putBackText({ queued, skipped, more }: PutBack): string {
  const skippedText = skipped > 0 ? ` ${skipped} could not be retried.` : "";
  const moreText = more ? " More remain: retry again." : "";
  return `${queued} put back on the queue.${skippedText}${moreText}`;
}

function announcePutBack(result: PutBack): void {
  const text = putBackText(result);
  if (result.queued === 0 && result.skipped > 0) toast.error(text);
  else if (result.skipped > 0 || result.more) toast.warning(text);
  else toast.success(text);
}

export function useRetryFailed(collection: string) {
  const retry = useRetryCollectionTranslations();
  return {
    busy: retry.isPending,
    send: () => {
      retry.mutate(collection, {
        onSuccess: announcePutBack,
        onError: (error) => toast.error(error.message),
      });
    },
  };
}
