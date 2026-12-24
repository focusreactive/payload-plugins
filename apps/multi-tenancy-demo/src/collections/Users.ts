import type { CollectionConfig } from "payload";

// The multi-tenant plugin adds a `tenants` array field to this auth collection,
// which drives the tenant selector in the admin panel. Who may do what is decided
// in src/access.policy.ts from `roles` and `tenants`.
export const Users: CollectionConfig = {
  admin: {
    useAsTitle: "email",
  },
  auth: true,
  fields: [
    {
      name: "name",
      type: "text",
    },
    {
      name: "roles",
      type: "select",
      hasMany: true,
      options: [
        { label: "Admin (every tenant)", value: "admin" },
        { label: "Editor (own tenants)", value: "editor" },
      ],
    },
  ],
  slug: "users",
};
