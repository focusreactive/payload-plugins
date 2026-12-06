"use client";

import { useQuery } from "@tanstack/react-query";
import { getCommentsKey } from "../queryKeys";
import type { FindAllCommentsArgs } from "../../services/findAllComments";
import { useCommentsRequest } from "../useCommentsRequest";
import { useCommentsDrawer } from "../../providers/CommentsDrawerProvider";
import { useCommentsQueryClient } from "../../providers/CommentsQueryClientProvider";
import type { Comment, QueryContext } from "../../types";
import { useCapabilities } from "./useCapabilitiesQuery";
import { COMMENTS_ENDPOINT_PATHS, REFETCH_INTERVAL } from "../../constants";

export function useCommentsQuery(ctx: QueryContext) {
  const queryClient = useCommentsQueryClient();
  const { isOpen } = useCommentsDrawer();
  const request = useCommentsRequest();
  const { view: canView } = useCapabilities();

  return useQuery(
    {
      queryKey: getCommentsKey(ctx),
      queryFn: async () => {
        const params: FindAllCommentsArgs =
          ctx.mode === "doc"
            ? { collectionSlug: ctx.collectionSlug, documentId: Number(ctx.docId) }
            : ctx.mode === "global-doc"
              ? { globalSlug: ctx.globalSlug }
              : {};

        const res = await request<FindAllCommentsArgs, Comment[]>(
          COMMENTS_ENDPOINT_PATHS.list,
          params
        );

        if (!res.success) throw new Error(res.error);

        return res.data;
      },
      enabled: canView,
      staleTime: 0,
      refetchInterval: isOpen ? REFETCH_INTERVAL : false,
      refetchIntervalInBackground: false,
    },
    queryClient
  );
}
