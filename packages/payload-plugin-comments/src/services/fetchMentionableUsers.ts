import type { PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import type { CommentsServer } from "./context";
import { scopeOf } from "./tenancy";
import { mentionableUsers } from "./users";

export const fetchMentionableUsers =
  (server: CommentsServer) =>
  async ({ req, principal }: PanelHandlerArgs<undefined>) =>
    await mentionableUsers(req, server, scopeOf(server, principal.user));
