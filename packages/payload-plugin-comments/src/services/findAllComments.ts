import type { PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import type { Where } from "payload";
import type { Comment } from "../types";
import { findComments, type Tools, toClientComments } from "./comments";
import type { CommentsServer } from "./context";
import { recordOf } from "./input";
import {
  configuredTargetsWhere,
  parseOptionalTarget,
  readableTargetKeys,
  readTarget,
  type Target,
  targetKey,
  targetOf,
  targetWhere,
} from "./target";
import { commentTenantWhere, hasNoTenants, scopeOf } from "./tenancy";

export interface FindAllCommentsArgs {
  collectionSlug?: string | null;
  documentId?: number | null;
  globalSlug?: string | null;
}

export interface ListInput {
  target: Target | null;
}

export const parseListInput =
  (server: CommentsServer, slug: (input: unknown) => string) =>
  (raw: unknown): ListInput => ({ target: parseOptionalTarget(server, slug, recordOf(raw)) });

export const visibleComments = async (
  server: CommentsServer,
  tools: Tools,
  target: Target | null,
  extra: Where[] = []
): Promise<Comment[]> => {
  const { caller, req } = tools;
  const scope = req.user ? scopeOf(server, req.user) : null;
  if (hasNoTenants(scope)) {
    return [];
  }
  if (target) {
    await readTarget(server, caller, target);
  }
  const tenantWhere = commentTenantWhere(scope);
  const comments = await findComments(
    tools,
    "list comments on documents the caller can read, in the caller's tenants",
    {
      and: [
        target ? targetWhere(target) : configuredTargetsWhere(server),
        ...(tenantWhere ? [tenantWhere] : []),
        ...extra,
      ],
    }
  );
  if (target) {
    return comments;
  }
  const readable = await readableTargetKeys(caller, comments);
  return comments.filter((comment) => {
    const commentTarget = targetOf(comment);
    return commentTarget !== null && readable.has(targetKey(commentTarget));
  });
};

export const findAllComments =
  (server: CommentsServer) =>
  async ({ input, caller, system, req }: PanelHandlerArgs<ListInput>) =>
    await toClientComments(
      server,
      { system, req },
      await visibleComments(server, { caller, system, req }, input.target)
    );
