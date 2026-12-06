"use client";

import { useAuth } from "@payloadcms/ui";
import { useQuery } from "@tanstack/react-query";
import { COMMENTS_ENDPOINT_PATHS } from "../../constants";
import { useCommentsQueryClient } from "../../providers/CommentsQueryClientProvider";
import type { CommentsCapability } from "../../types";
import { QUERY_KEYS } from "../queryKeys";
import { useCommentsRequest } from "../useCommentsRequest";

type Capabilities = Record<CommentsCapability, boolean>;

const NONE: Capabilities = { view: false, comment: false, resolve: false, moderate: false };

export function useCapabilities(): Capabilities {
  const queryClient = useCommentsQueryClient();
  const request = useCommentsRequest();
  const { user } = useAuth();

  const { data } = useQuery(
    {
      queryKey: QUERY_KEYS.capabilities(user?.id),
      enabled: Boolean(user),
      queryFn: async () => {
        const res = await request<undefined, Capabilities>(COMMENTS_ENDPOINT_PATHS.capabilities);

        return res.success ? res.data : NONE;
      },
      staleTime: Number.POSITIVE_INFINITY,
    },
    queryClient
  );

  return data ?? NONE;
}
