import type { CollectionConfig } from "payload";

export const ROLES = ["admin", "editor", "author"] as const;

const KIT = "@focus-reactive/payload-plugin-admin-kit/rsc";

export const Users: CollectionConfig = {
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "roles", "updatedAt"],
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
      name: "roles",
      type: "select",
      hasMany: true,
      options: [...ROLES],
      admin: {
        position: "sidebar",
        components: {
          Cell: {
            path: `${KIT}#StatusCell`,
            clientProps: { tones: { admin: "accent", editor: "positive", author: "neutral" } },
          },
        },
      },
    },
  ],
  slug: "users",
};
