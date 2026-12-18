import type { CommentsServer, PanelCall } from "./context";
import { scopeOf } from "./tenancy";
import { mentionableUsers } from "./users";

export const fetchMentionableUsers =
  (server: CommentsServer) =>
  async ({ req, principal }: Pick<PanelCall<undefined>, "principal" | "req">) =>
    await mentionableUsers(req, server, scopeOf(server, principal.user));
