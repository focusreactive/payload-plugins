import type { Access, CollectionConfig, SelectFieldSingleValidation } from "payload";

export const ROLES = ["admin", "editor", "author"] as const;

const KIT = "@focus-reactive/payload-plugin-admin-kit/rsc";

type Role = (typeof ROLES)[number];

const validateRole: SelectFieldSingleValidation = (value, { operation, previousValue, req }) => {
  if (value) {
    return ROLES.includes(value as Role) || `Pick one of: ${ROLES.join(", ")}.`;
  }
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
    defaultColumns: ["title", "role", "updatedAt"],
  },
  auth: true,
  fields: [
    {
      name: "title",
      type: "text",
      admin: {
        components: {
          Cell: { path: `${KIT}#StackedCell`, clientProps: { secondary: "email" } },
        },
      },
    },
    {
      name: "role",
      type: "select",
      options: [...ROLES],
      defaultValue: ({ user }) => (user ? "author" : "admin"),
      validate: validateRole,
      saveToJWT: true,
      access: { update: isAdmin },
      admin: {
        position: "sidebar",
        components: {
          Cell: {
            path: `${KIT}#StatusCell`,
            clientProps: { tones: { admin: "accent", editor: "positive", author: "neutral" } },
          },
          Field: {
            path: `${KIT}#StatusSteps`,
            clientProps: { dates: ["createdAt", "updatedAt"] },
          },
        },
      },
    },
    {
      name: "roles",
      type: "select",
      hasMany: true,
      options: ["admin", "editor"],
    },
  ],
  slug: "users",
};
