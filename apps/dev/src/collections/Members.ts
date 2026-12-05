import type { CollectionConfig } from "payload";

// Signed-in site visitors who are not CMS users, so the sandbox has a principal of another auth collection.
export const Members: CollectionConfig = {
  slug: "members",
  admin: {
    useAsTitle: "email",
  },
  auth: true,
  fields: [
    {
      name: "name",
      type: "text",
    },
  ],
};
