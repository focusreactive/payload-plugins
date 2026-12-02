import type { Access } from "payload";
import { isAdminUser } from "../../utils/access/isAdminUser";

/**
 * Only users of the admin user collection (`config.admin.user`) may use the
 * plugin's collections directly. Users of other auth collections (e.g. MCP
 * API keys) are refused. Plugin code that passes `overrideAccess: true` is
 * unaffected.
 */
export const isAdminCollectionUser: Access = ({ req }) => isAdminUser(req.payload, req.user);
