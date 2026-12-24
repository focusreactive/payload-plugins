import { GuardError, type PanelHandlerArgs, project } from "@focus-reactive/payload-plugin-guard";
import type { Where } from "payload";
import { COMMENT_READS_COLLECTION_SLUG, DEFAULT_COLLECTION_SLUG, LIST_LIMIT } from "../constants";
import type { Comment } from "../types";
import { collectUserIds, withPublicUsers } from "../utils/user/publicUser";
import type { CommentsServer } from "./context";
import { readTarget, targetOf } from "./target";
import { inScope, scopeOf } from "./tenancy";
import { publicUsersById } from "./users";

export type Tools = Pick<PanelHandlerArgs<unknown>, "caller" | "system" | "req">;
export type SystemTools = Pick<PanelHandlerArgs<unknown>, "system" | "req">;

export const findComments = async (
  { system }: SystemTools,
  reason: string,
  where: Where,
  limit = LIST_LIMIT
): Promise<Comment[]> => {
  const result = await system(reason).find({
    collection: DEFAULT_COLLECTION_SLUG,
    where,
    sort: "-createdAt",
    limit,
    depth: 0,
  });
  return project(result, ({ docs }) => docs as unknown as Comment[]) as Comment[];
};

export const loadComment = async (
  server: CommentsServer,
  { caller, system, req }: Tools,
  id: number
): Promise<Comment> => {
  const [comment] = await findComments(
    { system, req },
    "load the comment the caller acts on, before checking the caller may see it",
    { id: { equals: id } },
    1
  );
  const target = comment ? targetOf(comment) : null;
  if (!(comment && target && req.user && inScope(scopeOf(server, req.user), comment.tenant))) {
    throw new GuardError(404, "Not Found");
  }
  await readTarget(server, caller, target);
  return comment;
};

export const authorId = (comment: Comment) => {
  const { author } = comment;
  return typeof author === "object" && author !== null ? author.id : author;
};

const readCommentIds = async ({ system, req }: SystemTools, ids: number[]) => {
  if (ids.length === 0 || !req.user) {
    return new Set<number>();
  }
  const result = await system("find which of the listed comments the caller has read").find({
    collection: COMMENT_READS_COLLECTION_SLUG,
    where: { and: [{ user: { equals: req.user.id } }, { comment: { in: ids } }] },
    limit: ids.length,
    depth: 0,
    pagination: false,
  });
  return new Set(project(result, ({ docs }) => docs.map((doc) => Number(doc.comment))));
};

export const toClientComments = async (
  server: CommentsServer,
  tools: SystemTools,
  comments: Comment[]
): Promise<Comment[]> => {
  const [users, read] = await Promise.all([
    publicUsersById(tools.req, server, collectUserIds(comments)),
    readCommentIds(
      tools,
      comments.map((comment) => comment.id)
    ),
  ]);
  return withPublicUsers(comments, users).map(({ tenant: _tenant, ...comment }) => ({
    ...comment,
    isReadByCurrentUser: read.has(comment.id),
  }));
};

export const unreadCommentIds = async (tools: SystemTools, comments: Comment[]) => {
  const read = await readCommentIds(
    tools,
    comments.map((comment) => comment.id)
  );
  return comments.filter((comment) => !read.has(comment.id)).map((comment) => comment.id);
};
