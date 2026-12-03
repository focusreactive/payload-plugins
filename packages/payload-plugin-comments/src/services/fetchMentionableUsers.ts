import type { Where } from "payload";
import type { Response, ServiceContext, User } from "../types";
import { getDefaultErrorMessage } from "../utils/error/getDefaultErrorMessage";
import { buildPathSelect } from "../utils/general/buildPathSelect";
import {
  getAdminUserSlug,
  getUsernameFieldPath,
  toMentionableUser,
} from "../utils/user/publicUser";
import { getCurrentTenantId } from "./getCurrentTenantId";

export async function fetchMentionableUsers({
  payload,
  headers,
}: ServiceContext): Promise<Response<User[]>> {
  try {
    const usernameFieldPath = getUsernameFieldPath(payload);

    const tenantId = getCurrentTenantId(payload, headers);

    const where: Where = tenantId
      ? {
          or: [{ tenant: { equals: tenantId } }, { tenant: { exists: false } }],
        }
      : {};

    const usersRes = await payload.find({
      collection: getAdminUserSlug(payload),
      overrideAccess: true,
      limit: 200,
      depth: 0,
      where: Object.keys(where).length ? where : undefined,
      select: buildPathSelect(usernameFieldPath),
    });

    // Only id + display name leave the server. Never fall back to the email.
    const data = (usersRes.docs as unknown as User[]).map((user) =>
      toMentionableUser(user, usernameFieldPath)
    );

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
