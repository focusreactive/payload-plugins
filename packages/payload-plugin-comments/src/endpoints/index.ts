import type { Guard, PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import { COMMENTS_ENDPOINT_PATHS as PATHS } from "../constants";
import { countUnreadMentions, parseCountInput } from "../services/countUnreadMentions";
import { type CreateInput, createComment, parseCreateInput } from "../services/createComment";
import type { CommentsServer } from "../services/context";
import { deleteComment, parseDeleteInput } from "../services/deleteComment";
import { fetchMentionableUsers } from "../services/fetchMentionableUsers";
import { fetchFieldLabels, parseFieldLabelsInput } from "../services/fieldLabels/fetchFieldLabels";
import { findAllComments, parseListInput } from "../services/findAllComments";
import { getDocumentTitles, parseTitlesInput } from "../services/getDocumentTitles";
import { markCommentRead, parseMarkReadInput } from "../services/markCommentRead";
import { parseResolveInput, resolveComment } from "../services/resolveComment";
import type { CommentsCapability } from "../types";

export const registerEndpoints = (guard: Guard<CommentsCapability>, server: CommentsServer) => {
  const panel = { kind: "panel", method: "post" } as const;
  guard.endpoint({
    ...panel,
    capability: "view",
    path: PATHS.list,
    input: parseListInput(server, guard.slug),
    handler: findAllComments(server),
  });
  guard.endpoint({
    ...panel,
    capability: "view",
    path: PATHS.unreadMentionsCount,
    input: parseCountInput(server, guard.slug),
    handler: countUnreadMentions(server),
  });
  guard.endpoint({
    ...panel,
    capability: "view",
    path: PATHS.documentTitles,
    input: parseTitlesInput(server),
    handler: getDocumentTitles(server),
  });
  guard.endpoint({
    ...panel,
    capability: "view",
    path: PATHS.fieldLabels,
    input: parseFieldLabelsInput(server),
    handler: fetchFieldLabels,
  });
  guard.endpoint({
    ...panel,
    capability: "view",
    path: PATHS.markRead,
    input: parseMarkReadInput,
    handler: markCommentRead(server),
  });
  guard.endpoint({
    ...panel,
    capability: "comment",
    path: PATHS.mentionableUsers,
    input: () => undefined,
    handler: fetchMentionableUsers(server),
  });
  guard.endpoint({
    ...panel,
    capability: "comment",
    path: PATHS.create,
    input: parseCreateInput(server, guard.slug),
    handler: async (args: PanelHandlerArgs<CreateInput>) =>
      Response.json(await createComment(server)(args), { status: 201 }),
  });
  guard.endpoint({
    ...panel,
    capability: "view",
    path: PATHS.delete,
    input: parseDeleteInput,
    handler: deleteComment(server),
  });
  guard.endpoint({
    ...panel,
    capability: "resolve",
    path: PATHS.resolve,
    input: parseResolveInput,
    handler: resolveComment(server),
  });
};
