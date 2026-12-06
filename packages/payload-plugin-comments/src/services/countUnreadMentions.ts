import type { PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import type { Where } from "payload";
import { unreadCommentIds } from "./comments";
import type { CommentsServer } from "./context";
import { visibleComments } from "./findAllComments";
import { optionalString, recordOf } from "./input";
import { parseOptionalTarget, type Target } from "./target";

export interface CountUnreadMentionsArgs {
  collectionSlug?: string | null;
  documentId?: number | null;
  globalSlug?: string | null;
  locale?: string | null;
}

export interface CountInput {
  target: Target | null;
  locale: string | null;
}

export const parseCountInput =
  (server: CommentsServer, slug: (input: unknown) => string) =>
  (raw: unknown): CountInput => {
    const input = recordOf(raw);
    return {
      target: parseOptionalTarget(server, slug, input),
      locale: optionalString(input.locale, 64, "locale"),
    };
  };

export const countUnreadMentions =
  (server: CommentsServer) =>
  async ({ input, caller, system, req, principal }: PanelHandlerArgs<CountInput>) => {
    const me = principal.user.id;
    const mentionsMe: Where[] = [
      { "mentions.user": { equals: me } },
      { author: { not_equals: me } },
      { isResolved: { equals: false } },
      ...(input.locale
        ? [{ or: [{ locale: { equals: input.locale } }, { locale: { exists: false } }] }]
        : []),
    ];
    const comments = await visibleComments(
      server,
      { caller, system, req },
      input.target,
      mentionsMe
    );
    return { count: (await unreadCommentIds({ system, req }, comments)).length };
  };
