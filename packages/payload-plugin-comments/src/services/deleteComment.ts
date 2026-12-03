import { DEFAULT_COLLECTION_SLUG } from "../constants";
import { getDefaultErrorMessage } from "../utils/error/getDefaultErrorMessage";
import type { Response, ServiceContext } from "../types";

export interface DeleteCommentArgs {
  id: number | string;
}

export async function deleteComment(
  { payload, user }: ServiceContext,
  { id }: DeleteCommentArgs
): Promise<Response<{ id: number | string }>> {
  try {
    const deleted = await payload.delete({
      collection: DEFAULT_COLLECTION_SLUG,
      id,
      depth: 0,
      overrideAccess: false,
      user,
    });

    // Only the id: the deleted document would otherwise carry its user relations.
    return {
      success: true,
      data: { id: deleted.id },
    };
  } catch (e) {
    console.error(`Failed to delete ${id} comment`, e);

    return {
      success: false,
      error: getDefaultErrorMessage(e),
    };
  }
}
