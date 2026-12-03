import type { Response, Comment, ServiceContext } from "../types";
import { DEFAULT_COLLECTION_SLUG } from "../constants";
import { getDefaultErrorMessage } from "../utils/error/getDefaultErrorMessage";
import { attachCommentUsers } from "../utils/user/publicUser";

export interface ResolveCommentArgs {
  id: number | string;
  resolved: boolean;
}

export async function resolveComment(
  { payload, user }: ServiceContext,
  { id, resolved }: ResolveCommentArgs
): Promise<Response<Comment>> {
  try {
    const res = await payload.update({
      collection: DEFAULT_COLLECTION_SLUG,
      id,
      data: {
        isResolved: resolved,
        resolvedBy: resolved ? user.id : null,
        resolvedAt: resolved ? new Date().toISOString() : null,
      },
      depth: 0,
      overrideAccess: false,
      user,
    });

    // Same user shape as the comment list.
    const [comment] = await attachCommentUsers(payload, [res as unknown as Comment]);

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
