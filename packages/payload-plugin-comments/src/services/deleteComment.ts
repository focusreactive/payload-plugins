import { GuardError, type PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import { DEFAULT_COLLECTION_SLUG } from "../constants";
import { authorId, loadComment } from "./comments";
import type { CommentsServer } from "./context";
import { isId, recordOf } from "./input";

export interface DeleteCommentArgs {
  id: number;
}

export const parseDeleteInput = (raw: unknown): DeleteCommentArgs => {
  const { id } = recordOf(raw);
  if (!isId(id)) {
    throw new GuardError(400, "id is required");
  }
  return { id };
};

export const deleteComment =
  (server: CommentsServer) =>
  async ({ input, caller, system, req, principal }: PanelHandlerArgs<DeleteCommentArgs>) => {
    const comment = await loadComment(server, { caller, system, req }, input.id);
    const ownComment = String(authorId(comment)) === String(principal.user.id);
    const allowed = ownComment ? server.access.comment : server.access.moderate;
    if (!(await allowed({ req }))) {
      throw new GuardError(403, "Forbidden");
    }
    await system("delete a comment its author or a moderator removed").delete({
      collection: DEFAULT_COLLECTION_SLUG,
      id: input.id,
    });
    return { id: input.id };
  };
