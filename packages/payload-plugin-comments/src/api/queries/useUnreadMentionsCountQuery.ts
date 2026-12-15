"use client";

import { useQuery } from "@tanstack/react-query";
import { QUERY_KEYS } from "../queryKeys";
import type { CountUnreadMentionsArgs } from "../../services/countUnreadMentions";
import { useCommentsRequest } from "../useCommentsRequest";
import { useCommentsQueryClient } from "../../providers/CommentsQueryClientProvider";
import { COMMENTS_ENDPOINT_PATHS, UNREAD_COUNT_REFETCH_INTERVAL } from "../../constants";
import type { Mode } from "../../types";
import { useCapabilities } from "./useCapabilitiesQuery";

interface Props {
  mode: Mode;
  collectionSlug: string | null | undefined;
  documentId: number | null | undefined;
  globalSlug: string | null;
  locale: string | null | undefined;
}

export function useUnreadMentionsCountQuery({
  mode,
  collectionSlug,
  documentId,
  globalSlug,
  locale,
}: Props) {
  const queryClient = useCommentsQueryClient();
  const request = useCommentsRequest();
  const { view: canView } = useCapabilities();

  return useQuery(
    {
      queryKey: QUERY_KEYS.unreadMentionsCount({
        mode,
        collectionSlug,
        documentId,
        globalSlug,
        locale,
      }),
      queryFn: async () => {
        const target: CountUnreadMentionsArgs =
          mode === "document"
            ? { collectionSlug, documentId }
            : mode === "global-document"
              ? { globalSlug }
              : {};
        const res = await request<CountUnreadMentionsArgs, { count: number }>(
          COMMENTS_ENDPOINT_PATHS.unreadMentionsCount,
          { ...target, locale }
        );

        if (!res.success) throw new Error(res.error);

        return res.data;
      },
      enabled: canView,
      staleTime: 0,
      refetchInterval: UNREAD_COUNT_REFETCH_INTERVAL,
      refetchIntervalInBackground: false,
      refetchOnWindowFocus: true,
    },
    queryClient
  );
}
