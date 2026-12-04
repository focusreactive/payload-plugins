import type { SanitizedConfig, TypedUser } from "payload";
import { formatAdminURL } from "payload/shared";

import { allowedFor } from "../roles.js";

export type ViewDecision = "login" | "unauthorized" | "refuse" | "render";

export const viewAccess = ({
  user,
  canAccessAdmin,
  viewerRoles,
  allowed,
}: {
  user: TypedUser | null;
  canAccessAdmin: boolean;
  viewerRoles: string[];
  allowed: string[];
}): ViewDecision => {
  if (!user) {
    return "login";
  }
  if (!canAccessAdmin) {
    return "unauthorized";
  }
  return allowedFor(allowed, viewerRoles) ? "render" : "refuse";
};

export const loginRedirect = (config: SanitizedConfig, path: `/${string}`): string => {
  const adminRoute = config.routes.admin;
  const login = formatAdminURL({ adminRoute, path: config.admin.routes.login });
  return `${login}?redirect=${encodeURIComponent(formatAdminURL({ adminRoute, path }))}`;
};
