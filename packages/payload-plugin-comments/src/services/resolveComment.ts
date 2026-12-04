import { GuardError, type PanelHandlerArgs, project } from "@focus-reactive/payload-plugin-guard";
import { DEFAULT_COLLECTION_SLUG } from "../constants";
import type { Comment } from "../types";
import { loadComment, toClientComments } from "./comments";
import type { CommentsServer } from "./context";
import { isId, recordOf } from "./input";

export interface ResolveCommentArgs {
  id: number;
  resolved: boolean;
}

export const parseResolveInput = (raw: unknown): ResolveCommentArgs => {
  const { id, resolved } = recordOf(raw);
  if (!(isId(id) && typeof resolved === "boolean")) {
    throw new GuardError(400, "id and resolved are required");
  }
  return { id, resolved };
};

export const resolveComment =
  (server: CommentsServer) =>
  async ({ input, caller, system, req, principal }: PanelHandlerArgs<ResolveCommentArgs>) => {
    await loadComment(server, { caller, system, req }, input.id);
    const updated = await system(
      "record who resolved or reopened a comment on a document the caller can read"
    )
      .update({
        collection: DEFAULT_COLLECTION_SLUG,
        id: input.id,
        depth: 0,
        data: {
          isResolved: input.resolved,
          resolvedBy: input.resolved ? principal.user.id : null,
          resolvedAt: input.resolved ? new Date().toISOString() : null,
        },
      })
      .then((doc) => project(doc, (value) => value as unknown as Comment));
    const [comment] = await toClientComments(server, { system, req }, [updated]);
    return comment;
  };
