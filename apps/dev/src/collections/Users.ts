import type { Access, CollectionConfig } from "payload";

export const ROLES = ["admin", "editor", "author"] as const;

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
      saveToJWT: true,
      access: { update: isAdmin },
    },
  ],
  slug: "users",
};
