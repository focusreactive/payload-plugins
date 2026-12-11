type KeyedUser = { id?: number | string; collection?: unknown };

export function userKey(user: KeyedUser | null | undefined): string | null {
  if (user?.id === undefined) return null;
  return typeof user.collection === "string" ? `${user.collection}:${user.id}` : String(user.id);
}
