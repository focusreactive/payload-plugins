import { getDefaultErrorMessage } from "../utils/error/getDefaultErrorMessage";
import type { Response, Comment, ServiceContext } from "../types";
import { DEFAULT_COLLECTION_SLUG, FALLBACK_USERNAME } from "../constants";
import { sendMentionEmails } from "./sendMentionEmails";
import { attachCommentUsers } from "../utils/user/publicUser";

export interface CreateCommentArgs {
  documentId?: number | null;
  collectionSlug?: string | null;
  globalSlug?: string | null;
  text: string;
  fieldPath?: string | null;
  mentionIds?: number[];
  locale?: string | null;
}

export async function createComment(
  { payload, user }: ServiceContext,
  {
    documentId,
    collectionSlug,
    globalSlug,
    text,
    fieldPath = null,
    mentionIds = [],
    locale = null,
  }: CreateCommentArgs
): Promise<Response<Comment>> {
  try {
    if (!globalSlug && (!documentId || !collectionSlug)) {
      return {
        success: false,
        error: "No document registered",
      };
    }

    const mentions = mentionIds.map((id) => ({ user: id }));

    const data = globalSlug
      ? {
          globalSlug,
          documentId: null,
          collectionSlug: null,
          fieldPath,
          locale,
          text,
          author: user.id,
          isResolved: false,
          mentions,
        }
      : {
          documentId,
          collectionSlug,
          fieldPath,
          locale,
          text,
          author: user.id,
          isResolved: false,
          mentions,
        };

    const created = await payload.create({
      collection: DEFAULT_COLLECTION_SLUG,
      data,
      depth: 0,
      overrideAccess: false,
      user,
    });

    // Same user shape as the comment list, so optimistic and refetched data match.
    const [comment] = await attachCommentUsers(payload, [created as unknown as Comment]);

    if (mentionIds.length > 0) {
      sendMentionEmails({
        mentionIds,
        authorName: user.name ?? user.email ?? FALLBACK_USERNAME,
        commentText: text,
        collectionSlug: collectionSlug ?? globalSlug ?? "",
        documentId: documentId,
        payload,
      });
    }

    return {
      success: true,
      data: comment as Comment,
    };
  } catch (err) {
    return {
      success: false,
      error: getDefaultErrorMessage(err),
    };
  }
}
