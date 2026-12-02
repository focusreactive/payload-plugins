import { GuardError, type PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import { COMMENT_READS_COLLECTION_SLUG } from "../constants";
import { authorId, loadComment } from "./comments";
import type { CommentsServer } from "./context";
import { isId, recordOf } from "./input";
import { relationId } from "./tenancy";

export interface MarkCommentReadArgs {
  commentId: number;
}

export const parseMarkReadInput = (raw: unknown): MarkCommentReadArgs => {
  const { commentId } = recordOf(raw);
  if (!isId(commentId)) {
    throw new GuardError(400, "commentId is required");
  }
  return { commentId };
};

export const markCommentRead =
  (server: CommentsServer) =>
  async ({ input, caller, system, req, principal }: PanelHandlerArgs<MarkCommentReadArgs>) => {
    const me = String(principal.user.id);
    const comment = await loadComment(server, { caller, system, req }, input.commentId);
    if (String(authorId(comment)) === me || comment.isResolved) {
      return { alreadyRead: true };
    }
    if (!comment.mentions?.some((mention) => String(relationId(mention.user)) === me)) {
      throw new GuardError(400, "Not mentioned");
    }
    const reads = system("record that the caller read a comment that mentions them");
    const { totalDocs } = await reads.count({
      collection: COMMENT_READS_COLLECTION_SLUG,
      where: {
        and: [{ comment: { equals: comment.id } }, { user: { equals: principal.user.id } }],
      },
    });
    if (totalDocs > 0) {
      return { alreadyRead: true };
    }
    await reads.create({
      collection: COMMENT_READS_COLLECTION_SLUG,
      depth: 0,
      data: { comment: comment.id, user: principal.user.id, readAt: new Date().toISOString() },
    });
    return { alreadyRead: false };
  };
