import type { CollectionConfig } from "payload";

export const Users: CollectionConfig = {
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
      name: "roles",
      type: "select",
      hasMany: true,
      options: ["admin", "editor"],
    },
  ],
  slug: "users",
};
