import type { Access, CollectionConfig, SelectFieldSingleValidation } from "payload";

export const ROLES = ["admin", "editor", "author"] as const;

type Role = (typeof ROLES)[number];

const validateRole: SelectFieldSingleValidation = (value, { operation, previousValue, req }) => {
  if (value) {
    return ROLES.includes(value as Role) || `Pick one of: ${ROLES.join(", ")}.`;
  }
  // A request without a user is trusted code (the seed); a legacy row may be saved as it is.
  return (operation === "update" && !previousValue) || !req.user || "Pick a role.";
};

// Users created before roles existed have none and keep full access.
export const roleOf = (user: unknown): string | undefined =>
  user ? ((user as { role?: string | null }).role ?? "admin") : undefined;

export const isAdmin = ({ req }: { req: { user?: unknown } }): boolean =>
  roleOf(req.user) === "admin";

const adminOrSelf: Access = ({ req }) =>
  isAdmin({ req }) || (req.user ? { id: { equals: req.user.id } } : false);

export const Users: CollectionConfig = {
  access: {
    create: isAdmin,
    delete: isAdmin,
    update: adminOrSelf,
  },
  admin: {
    useAsTitle: "title",
  },
  auth: true,
  fields: [
    {
      name: "title",
      type: "text",
    },
    {
      name: "role",
      type: "select",
      options: [...ROLES],
      defaultValue: "author",
      validate: validateRole,
      saveToJWT: true,
      access: { update: isAdmin },
    },
  ],
  slug: "users",
};
