"use client";

import { useMutation } from "@tanstack/react-query";
import { getCommentsKey, getFieldLabelsKey, getDocumentTitlesKey, QUERY_KEYS } from "../queryKeys";
import type { CreateCommentArgs } from "../../services/createComment";
import { useCommentsRequest } from "../useCommentsRequest";
import { COMMENTS_ENDPOINT_PATHS } from "../../constants";
import { useCommentsQueryClient } from "../../providers/CommentsQueryClientProvider";
import type { Comment, User, QueryContext } from "../../types";

interface AddCommentVariables {
  ctx: QueryContext;
  text: string;
  fieldPath?: string | null;
  documentId?: number | null;
  collectionSlug?: string | null;
  globalSlug?: string | null;
  locale?: string | null;
  mentionIds: number[];
  currentUser: Comment["author"];
}

export function useAddCommentMutation() {
  const queryClient = useCommentsQueryClient();
  const request = useCommentsRequest();

  return useMutation(
    {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      mutationFn: ({
        ctx: _ctx,
        currentUser: _user,
        mentionIds: _mentionIds,
        ...data
      }: AddCommentVariables) =>
        request<CreateCommentArgs, Comment>(COMMENTS_ENDPOINT_PATHS.create, data),
      onMutate: async (variables) => {
        const {
          ctx,
          text,
          fieldPath,
          documentId,
          collectionSlug,
          globalSlug,
          locale,
          mentionIds,
          currentUser,
        } = variables;

        const key = getCommentsKey(ctx);

        await queryClient.cancelQueries({ queryKey: key });
        const snapshot = queryClient.getQueryData<Comment[]>(key);

        const cachedUsers = queryClient.getQueryData<User[]>(QUERY_KEYS.mentionableUsers()) ?? [];
        const selectedUsers = cachedUsers.filter(({ id }) => mentionIds.includes(id));
        const mentions = selectedUsers.map((user) => ({ id: null, user }));

        const optimisticComment: Comment = {
          id: -Date.now(),
          text,
          fieldPath: fieldPath ?? null,
          locale,
          documentId: documentId ?? null,
          collectionSlug: collectionSlug ?? null,
          globalSlug: globalSlug ?? null,
          isResolved: false,
          mentions,
          author: currentUser,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        queryClient.setQueryData<Comment[]>(key, (prev = []) => [optimisticComment, ...prev]);

        return { snapshot, ctx };
      },
      onError: (_err, _vars, context) => {
        if (context?.snapshot !== undefined) {
          queryClient.setQueryData(getCommentsKey(context.ctx), context.snapshot);
        }
      },
      onSettled: (_data, _err, _vars, context) => {
        if (!context?.ctx) return;

        const ctx = context.ctx;

        queryClient.invalidateQueries({ queryKey: getCommentsKey(ctx) });
        queryClient.invalidateQueries({ queryKey: getFieldLabelsKey(ctx) });
        queryClient.invalidateQueries({ queryKey: getDocumentTitlesKey(ctx) });
      },
    },
    queryClient
  );
}
