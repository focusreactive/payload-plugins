import type { TypedUser } from "payload";

import type { AdminKitOptions } from "./types.js";

export const viewerRoles = (
  options: AdminKitOptions,
  user: TypedUser | null | undefined
): string[] => {
  if (options.roles) {
    return options.roles(user);
  }
  const { roles, role } = (user ?? {}) as { roles?: unknown; role?: unknown };
  if (Array.isArray(roles) && roles.every((item) => typeof item === "string")) {
    return roles;
  }
  return typeof role === "string" ? [role] : [];
};

export const allowedFor = (allowed: string[] | undefined, roles: string[]): boolean =>
  !allowed || allowed.some((role) => roles.includes(role));
