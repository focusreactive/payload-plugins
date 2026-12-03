import type { CollectionSlug, Payload } from "payload";
import {
  FALLBACK_USERNAME,
  USERNAME_DEFAULT_FIELD_PATH,
  USERS_COLLECTION_SLUG,
} from "../../constants";
import type { Comment, CommentMention, User } from "../../types";
import { getCommentsPluginConfig } from "../access/getCommentsPluginConfig";
import { buildPathSelect } from "../general/buildPathSelect";
import { getValueByPath } from "../general/getValueByPath";

type RelationValue = number | string | User | null | undefined;

export function getUsernameFieldPath(payload: Payload): string {
  return getCommentsPluginConfig(payload).usernameFieldPath || USERNAME_DEFAULT_FIELD_PATH;
}

export function getAdminUserSlug(payload: Payload): CollectionSlug {
  return (payload.config?.admin?.user ?? USERS_COLLECTION_SLUG) as CollectionSlug;
}

/**
 * Display name for the browser. Never the email: when the name field is empty
 * or the plugin is configured to use `email` as the name, the UI fallback is used.
 */
export function resolvePublicName(user: User, usernameFieldPath: string): string | null {
  if (usernameFieldPath === "email") return null;

  return getValueByPath(user, usernameFieldPath);
}

/** Builds `{ id, <usernameFieldPath>: name }`, nesting dot paths so `resolveUsername` reads it. */
export function toPublicUser(
  user: User,
  usernameFieldPath: string,
  name: string | null = resolvePublicName(user, usernameFieldPath)
): User {
  const segments = usernameFieldPath.split(".");
  let value: unknown = name;

  for (const segment of segments.slice(1).reverse()) {
    value = { [segment]: value };
  }

  return { id: user.id, [segments[0] as string]: value };
}

/** Same as `toPublicUser`, but an empty name becomes the generic fallback label. */
export function toMentionableUser(user: User, usernameFieldPath: string): User {
  return toPublicUser(
    user,
    usernameFieldPath,
    resolvePublicName(user, usernameFieldPath) ?? FALLBACK_USERNAME
  );
}

function relationId(value: RelationValue): number | string | null {
  if (value == null) return null;
  if (typeof value === "object") return value.id ?? null;

  return value;
}

function collectUserIds(comments: Comment[]): Array<number | string> {
  const ids = new Set<number | string>();

  for (const comment of comments) {
    const author = relationId(comment.author);
    if (author != null) ids.add(author);

    const resolvedBy = relationId(comment.resolvedBy);
    if (resolvedBy != null) ids.add(resolvedBy);

    for (const mention of comment.mentions ?? []) {
      const mentioned = relationId(mention.user);
      if (mentioned != null) ids.add(mentioned);
    }
  }

  return [...ids];
}

function publicRelation(value: RelationValue, users: Map<string, User>): Comment["author"] {
  const id = relationId(value);
  if (id == null) return null;

  return users.get(String(id)) ?? (id as number);
}

function stripUsers(comment: Comment, users: Map<string, User>): Comment {
  const mentions = comment.mentions?.map(
    (mention): CommentMention => ({
      ...mention,
      user: publicRelation(mention.user, users),
    })
  );

  return {
    ...comment,
    ...(comment.author !== undefined && { author: publicRelation(comment.author, users) }),
    ...(comment.resolvedBy !== undefined && {
      resolvedBy: publicRelation(comment.resolvedBy, users),
    }),
    ...(mentions !== undefined && { mentions }),
  };
}

/**
 * Replaces every user relation on the comments (author, resolvedBy,
 * mentions[].user) with `{ id, <usernameFieldPath> }`, looked up in one query
 * that selects only the name field. Relations to users that no longer exist
 * keep their raw value (null for deleted authors, the id otherwise), so the
 * UI's "Deleted user" and mention-snapshot fallbacks keep working.
 */
export async function attachCommentUsers(
  payload: Payload,
  comments: Comment[]
): Promise<Comment[]> {
  const ids = collectUserIds(comments);
  if (ids.length === 0) return comments.map((comment) => stripUsers(comment, new Map()));

  const usernameFieldPath = getUsernameFieldPath(payload);

  const { docs } = await payload.find({
    collection: getAdminUserSlug(payload),
    where: { id: { in: ids } },
    select: buildPathSelect(usernameFieldPath),
    limit: ids.length,
    pagination: false,
    depth: 0,
    overrideAccess: true,
  });

  const users = new Map<string, User>();

  for (const doc of docs as unknown as User[]) {
    users.set(String(doc.id), toPublicUser(doc, usernameFieldPath));
  }

  return comments.map((comment) => stripUsers(comment, users));
}
