import type { CollectionConfig } from "payload";
import { COMMENT_READS_COLLECTION_SLUG, DEFAULT_COLLECTION_SLUG } from "../constants";

export const baseReadsCollection = (
  usersSlug: string
): Omit<CollectionConfig, "access" | "endpoints"> => ({
  slug: COMMENT_READS_COLLECTION_SLUG,
  labels: {
    singular: { en: "Comment read", es: "Lectura de comentario" },
    plural: { en: "Comment reads", es: "Lecturas de comentarios" },
  },
  admin: {
    hidden: true,
    useAsTitle: "id",
    defaultColumns: ["comment", "user", "readAt"],
  },
  timestamps: true,
  fields: [
    {
      name: "comment",
      type: "relationship",
      relationTo: DEFAULT_COLLECTION_SLUG,
      required: true,
      index: true,
    },
    {
      name: "user",
      type: "relationship",
      relationTo: usersSlug,
      required: true,
      index: true,
    },
    {
      name: "readAt",
      type: "date",
      required: true,
      defaultValue: () => new Date().toISOString(),
    },
  ],
});
