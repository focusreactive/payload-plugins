import type { CollectionConfig } from "payload";

import { ADMIN_GROUPS } from "@/lib/config/adminGroups";

export const Authors: CollectionConfig<"authors"> = {
  admin: {
    defaultColumns: ["name", "avatar", "updatedAt"],
    group: ADMIN_GROUPS.blog,
    pagination: {
      limits: [20, 50, 100],
    },
    useAsTitle: "name",
  },
  fields: [
    {
      fields: [
        {
          admin: { width: "50%" },
          label: {
            en: "Name",
            es: "Nombre",
          },
          name: "name",
          required: true,
          type: "text",
        },
        {
          admin: { width: "50%" },
          label: { en: "Photo", es: "Foto" },
          name: "avatar",
          relationTo: "media",
          type: "upload",
        },
      ],
      type: "row",
    },
  ],
  labels: {
    plural: {
      en: "Authors",
      es: "Autores",
    },
    singular: {
      en: "Author",
      es: "Autor",
    },
  },
  slug: "authors",
};
