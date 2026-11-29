import type { Where } from "payload";
import type { CommentsPluginConfigStorage, Response, ServiceContext, User } from "../types";
import { getValueByPath } from "../utils/general/getValueByPath";
import { getDefaultErrorMessage } from "../utils/error/getDefaultErrorMessage";
import { getCurrentTenantId } from "./getCurrentTenantId";
import { FALLBACK_USERNAME, USERNAME_DEFAULT_FIELD_PATH } from "../constants";

// Unlike resolveUsername, never falls back to the user's email.
function resolveMentionLabel(user: User, usernameFieldPath: string): string {
  if (usernameFieldPath === "email") return FALLBACK_USERNAME;

  return getValueByPath(user, usernameFieldPath) ?? FALLBACK_USERNAME;
}

export async function fetchMentionableUsers({
  payload,
  headers,
}: ServiceContext): Promise<Response<User[]>> {
  try {
    const pluginConfig = payload.config.admin?.custom?.commentsPlugin as
      | CommentsPluginConfigStorage
      | undefined;
    const usernameFieldPath = pluginConfig?.usernameFieldPath ?? USERNAME_DEFAULT_FIELD_PATH;

    const tenantId = getCurrentTenantId(payload, headers);

    const where: Where = tenantId
      ? {
          or: [{ tenant: { equals: tenantId } }, { tenant: { exists: false } }],
        }
      : {};

    const usersRes = await payload.find({
      collection: "users",
      overrideAccess: true,
      limit: 200,
      where: Object.keys(where).length ? where : undefined,
      select: {
        id: true,
        [usernameFieldPath]: true,
      },
    });

    // Only id + display name leave the server. Never fall back to the email.
    const data = usersRes.docs.map((user) => ({
      id: user.id,
      [usernameFieldPath]: resolveMentionLabel(user as User, usernameFieldPath),
    })) as User[];

    return {
      success: true,
      data,
    };
  } catch (e) {
    console.error(`Failed to fetch mentionable users`, e);

    return {
      success: false,
      error: getDefaultErrorMessage(e),
    };
  }
}
