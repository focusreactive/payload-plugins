import type { SanitizedConfig, TypedUser } from "payload";
import { formatAdminURL } from "payload/shared";

export type ViewDecision = "login" | "unauthorized" | "refuse" | "render";

export const viewAccess = ({
  user,
  canAccessAdmin,
  opensView,
}: {
  user: TypedUser | null;
  canAccessAdmin: boolean;
  opensView: boolean;
}): ViewDecision => {
  if (!user) {
    return "login";
  }
  if (!canAccessAdmin) {
    return "unauthorized";
  }
  return opensView ? "render" : "refuse";
};

export const loginRedirect = (config: SanitizedConfig, path: `/${string}`): string => {
  const adminRoute = config.routes.admin;
  const login = formatAdminURL({ adminRoute, path: config.admin.routes.login });
  return `${login}?redirect=${encodeURIComponent(formatAdminURL({ adminRoute, path }))}`;
};
