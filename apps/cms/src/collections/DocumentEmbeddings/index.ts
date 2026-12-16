import type { CollectionConfig } from "payload";

import { ADMIN_GROUPS } from "@/lib/config/adminGroups";

export const DocumentEmbeddings: CollectionConfig = {
  admin: {
    defaultColumns: ["documentId", "collection", "locale", "updatedAt"],
    group: ADMIN_GROUPS.system,
  },
  fields: [
    {
      name: "documentId",
      required: true,
      type: "text",
    },
    {
      fields: [
        {
          admin: { width: "50%" },
          name: "collection",
          options: [
            { label: "Page", value: "page" },
            { label: "Post", value: "post" },
          ],
          required: true,
          type: "select",
        },
        {
          admin: { width: "50%" },
          name: "locale",
          required: true,
          type: "text",
        },
      ],
      type: "row",
    },
  ],
  labels: {
    plural: {
      en: "Document Embeddings",
      es: "Incrustaciones de Documentos",
    },
    singular: {
      en: "Document Embedding",
      es: "Incrustación de Documento",
    },
  },
  slug: "document-embeddings",
};
