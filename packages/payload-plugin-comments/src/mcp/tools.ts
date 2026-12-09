import {
  GuardError,
  type Guard,
  type PanelHandlerArgs,
  principalOf,
  UNTRUSTED_NOTICE,
} from "@focus-reactive/payload-plugin-guard";
import { z } from "zod";
import { MAX_COMMENT_LENGTH, MAX_FIELD_PATH_LENGTH } from "../constants";
import { countUnreadMentions, parseCountInput } from "../services/countUnreadMentions";
import type { CommentsServer, PanelCall } from "../services/context";
import { createComment, parseCreateInput } from "../services/createComment";
import { deleteComment, parseDeleteInput } from "../services/deleteComment";
import { fetchMentionableUsers } from "../services/fetchMentionableUsers";
import { findAllComments, parseListInput } from "../services/findAllComments";
import { parseResolveInput, resolveComment } from "../services/resolveComment";
import type { CommentsCapability } from "../types";
import { fenceComment, fenceUsers } from "./fence";
import { COMMENTS_SKILL } from "./skill";

const target = {
  collectionSlug: z
    .string()
    .max(100)
    .optional()
    .describe("Slug of the collection of the document."),
  documentId: z.number().int().positive().optional().describe("Id of the document."),
  globalSlug: z.string().max(100).optional().describe("Slug of a global, instead of a document."),
};

const commentId = z.number().int().positive();

const panelCall =
  (guard: Guard<CommentsCapability>) =>
  <I, R>(run: (call: PanelCall<I>) => Promise<R>) =>
  async ({ input, caller, req }: Pick<PanelHandlerArgs<I>, "caller" | "input" | "req">) => {
    const principal = await principalOf(req);
    if (principal.kind !== "panel") {
      throw new GuardError(403, "Forbidden");
    }
    return await run({
      input,
      caller,
      req,
      principal,
      system: (reason) => guard.system(req, reason),
    });
  };

type AsPanel = ReturnType<typeof panelCall>;

const registerReadTools = (
  guard: Guard<CommentsCapability>,
  server: CommentsServer,
  asPanel: AsPanel
) => {
  guard.tool({
    name: "listComments",
    capability: "view",
    description:
      "Lists the comments on one document or global, newest first, or on every document the user can read when no target is given. Read the comments-plugin skill first.",
    parameters: target,
    input: parseListInput(server, guard.slug),
    handler: asPanel(async (call) => ({
      untrustedText: UNTRUSTED_NOTICE,
      comments: (await findAllComments(server)(call)).map(fenceComment),
    })),
  });
  guard.tool({
    name: "unreadMentions",
    capability: "view",
    description:
      "Counts the unresolved comments that mention the user and that the user has not read yet.",
    parameters: { ...target, locale: z.string().max(64).optional() },
    input: parseCountInput(server, guard.slug),
    handler: asPanel(countUnreadMentions(server)),
  });
};

const registerWriteTools = (
  guard: Guard<CommentsCapability>,
  server: CommentsServer,
  asPanel: AsPanel
) => {
  guard.tool({
    name: "addComment",
    capability: "comment",
    description:
      "Adds a comment to a document or global, optionally on one field. Mention a user with @(<user id>) in the text. Read the comments-plugin skill first.",
    parameters: {
      ...target,
      text: z.string().min(1).max(MAX_COMMENT_LENGTH),
      fieldPath: z.string().max(MAX_FIELD_PATH_LENGTH).optional(),
      locale: z.string().max(64).optional(),
    },
    input: parseCreateInput(server, guard.slug),
    handler: asPanel(async (call) => ({
      untrustedText: UNTRUSTED_NOTICE,
      comment: fenceComment(await createComment(server)(call)),
    })),
  });
  guard.tool({
    name: "resolveComment",
    capability: "resolve",
    description: "Resolves a comment, or reopens a resolved one.",
    parameters: { id: commentId, resolved: z.boolean() },
    input: parseResolveInput,
    handler: asPanel(async (call) => ({
      untrustedText: UNTRUSTED_NOTICE,
      comment: fenceComment(await resolveComment(server)(call)),
    })),
  });
  guard.tool({
    name: "deleteComment",
    capability: "view",
    description:
      "Deletes a comment for good. The user may delete their own comments, and other users' comments only with the moderate right.",
    parameters: { id: commentId },
    input: parseDeleteInput,
    handler: asPanel(deleteComment(server)),
  });
  guard.tool({
    name: "mentionableUsers",
    capability: "comment",
    description: "Lists the users a comment may mention, with the ids to write as @(<user id>).",
    parameters: {},
    input: () => undefined,
    handler: asPanel(async (call) => ({
      untrustedText: UNTRUSTED_NOTICE,
      users: fenceUsers(await fetchMentionableUsers(server)(call)),
    })),
  });
};

export const registerTools = (guard: Guard<CommentsCapability>, server: CommentsServer) => {
  const asPanel = panelCall(guard);
  registerReadTools(guard, server, asPanel);
  registerWriteTools(guard, server, asPanel);
  guard.skill(COMMENTS_SKILL);
};
