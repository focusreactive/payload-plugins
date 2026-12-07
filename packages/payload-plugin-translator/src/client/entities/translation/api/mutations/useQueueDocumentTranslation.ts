import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ofetch } from "ofetch";

import { useTranslateKitConfig } from "../../../../app/config/index.js";
import { handleNextApiError } from "../../../../shared/lib/errors/handleApiError.js";
import { DOCUMENT_STALENESS_QUERY_KEY } from "../queries/useDocumentStaleness.js";

type TranslationStrategy = "overwrite" | "skip_existing";

type Variables = {
  source_lng: string;
  // string (single mode) or string[] (multi mode) — the /enqueue endpoint accepts both and fans out.
  target_lng: string | string[];
  collection_slug: string;
  collection_id: Array<string | number>;
  select_all?: boolean;
  strategy?: TranslationStrategy;
  publish_on_translation?: boolean;
};

type Queued = {
  queued: number;
  documents: number;
};

export function useQueueDocumentTranslation() {
  const queryClient = useQueryClient();
  const { basePath } = useTranslateKitConfig();

  return useMutation({
    mutationKey: ["queue-document-translation"],
    mutationFn: async (variables: Variables): Promise<Queued> => {
      const { data } = await handleNextApiError(() =>
        ofetch<{ data: Queued }>(`/api${basePath}/enqueue`, {
          method: "post",
          body: variables,
        })
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["document-translation-status"] });
      queryClient.invalidateQueries({ queryKey: ["collection-translation-status"] });
      queryClient.invalidateQueries({ queryKey: [DOCUMENT_STALENESS_QUERY_KEY] });
    },
  });
}
