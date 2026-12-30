import { caller, project } from "@focus-reactive/payload-plugin-guard";
import { createLocalReq, type PayloadRequest, type TypedUser, type Where } from "payload";
import { MENTIONABLE_USERS_LIMIT } from "../constants";
import type { User } from "../types";
import { buildPathSelect } from "../utils/general/buildPathSelect";
import { resolvePublicName, toMentionableUser, toPublicUser } from "../utils/user/publicUser";
import type { CommentsServer } from "./context";
import { canReadTarget, type Target } from "./target";
import { hasNoTenants, type Scope, type TenantId, userTenantWhere } from "./tenancy";

export interface Recipient {
  id: number;
  name: string | null;
  email: string;
}

interface UserQuery {
  reason: string;
  where: Where | undefined;
  limit: number;
  withEmail?: boolean;
}

const findUsers = (
  req: PayloadRequest,
  server: CommentsServer,
  { reason, where, limit, withEmail = false }: UserQuery
) =>
  server.system(req, reason).find({
    collection: server.usersSlug,
    where,
    limit,
    depth: 0,
    pagination: false,
    select: { ...buildPathSelect(server.usernameFieldPath), ...(withEmail && { email: true }) },
  });

export const publicUsersById = async (
  req: PayloadRequest,
  server: CommentsServer,
  ids: readonly (number | string)[]
): Promise<Map<string, User>> => {
  if (ids.length === 0) {
    return new Map();
  }
  const result = await findUsers(req, server, {
    reason: "show the display names of comment authors, resolvers and mentioned users",
    where: { id: { in: [...ids] } },
    limit: ids.length,
  });
  return new Map(
    project(result, ({ docs }) =>
      (docs as unknown as User[]).map((user) => [
        String(user.id),
        toPublicUser(user, server.usernameFieldPath),
      ])
    ) as [string, User][]
  );
};

export const mentionableUsers = async (
  req: PayloadRequest,
  server: CommentsServer,
  scope: Scope | null
): Promise<User[]> => {
  if (hasNoTenants(scope)) {
    return [];
  }
  const result = await findUsers(req, server, {
    reason: "list the display names of the users the caller may mention",
    where: scope && !scope.all ? (userTenantWhere(server, scope.tenants) ?? undefined) : undefined,
    limit: MENTIONABLE_USERS_LIMIT,
  });
  return project(result, ({ docs }) =>
    (docs as unknown as User[]).map((user) => toMentionableUser(user, server.usernameFieldPath))
  ) as User[];
};

export const mentionRecipients = async (
  req: PayloadRequest,
  server: CommentsServer,
  ids: readonly number[],
  tenant: TenantId | null
): Promise<Recipient[]> => {
  if (ids.length === 0 || (server.tenancy && tenant === null)) {
    return [];
  }
  const tenantWhere = tenant === null ? null : userTenantWhere(server, [tenant]);
  const byId: Where = { id: { in: [...ids] } };
  const result = await findUsers(req, server, {
    reason:
      "resolve mentioned users in the comment's tenant to their names and notification addresses",
    where: tenantWhere ? { and: [byId, tenantWhere] } : byId,
    limit: ids.length,
    withEmail: server.mentionEmails,
  });
  return project(result, ({ docs }) =>
    (docs as unknown as User[]).map((user) => ({
      id: Number(user.id),
      name: resolvePublicName(user, server.usernameFieldPath),
      email: typeof user.email === "string" ? user.email : "",
    }))
  ) as Recipient[];
};

const loadUsers = async (req: PayloadRequest, server: CommentsServer, ids: readonly number[]) => {
  const result = await server
    .system(req, "check which mentioned users may read the document before they are mailed")
    .find({
      collection: server.usersSlug,
      where: { id: { in: [...ids] } },
      limit: ids.length,
      depth: 0,
      pagination: false,
    });
  return project(result, ({ docs }) => docs as unknown as TypedUser[]);
};

export const recipientsWhoCanRead = async (
  req: PayloadRequest,
  server: CommentsServer,
  recipients: readonly Recipient[],
  target: Target
): Promise<Recipient[]> => {
  if (recipients.length === 0) {
    return [];
  }
  const users = await loadUsers(
    req,
    server,
    recipients.map(({ id }) => id)
  );
  const readers = new Set<string>();
  for (const user of users) {
    const asUser = await createLocalReq(
      { user: { ...user, collection: server.usersSlug } },
      req.payload
    );
    if (await canReadTarget(caller(asUser), target)) {
      readers.add(String(user.id));
    }
  }
  return recipients.filter(({ id }) => readers.has(String(id)));
};
