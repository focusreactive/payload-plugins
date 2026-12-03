import type { Payload, TypedUser } from "payload";
import { USERS_COLLECTION_SLUG } from "../../constants";

/**
 * The comments UI lives in the admin panel, so only users of the admin user
 * collection may call the plugin endpoints. Users authenticated through any
 * other auth-enabled collection are refused.
 */
export function isAdminUser(payload: Payload, user: TypedUser | null | undefined): boolean {
  if (!user) return false;

  const adminUserSlug = payload.config?.admin?.user ?? USERS_COLLECTION_SLUG;
  const userCollection = (user as { collection?: string }).collection;

  return userCollection === adminUserSlug;
}
