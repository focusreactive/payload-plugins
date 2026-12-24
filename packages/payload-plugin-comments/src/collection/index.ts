import type { CollectionConfig } from "payload";
import { DEFAULT_COLLECTION_SLUG } from "../constants";

export const baseCollection = (
  usersSlug: string,
  tenantsSlug: string | null
): Omit<CollectionConfig, "access" | "endpoints"> => ({
  slug: DEFAULT_COLLECTION_SLUG,
  labels: {
    singular: { en: "Comment", es: "Comentario" },
    plural: { en: "Comments", es: "Comentarios" },
  },
  admin: {
    hidden: true,
    useAsTitle: "text",
    defaultColumns: ["author", "collectionSlug", "status", "createdAt"],
  },
  timestamps: true,
  fields: [
    {
      name: "documentId",
      type: "number",
      index: true,
    },
    {
      name: "collectionSlug",
      type: "text",
      index: true,
    },
    {
      name: "globalSlug",
      type: "text",
      index: true,
      admin: {
        description:
          "Slug of the Payload global being commented on. Null = collection document comment.",
      },
    },
    {
      name: "fieldPath",
      type: "text",
      index: true,
      admin: {
        description: "Dot-notation path of the field being commented on. Null = document-level.",
      },
    },
    {
      name: "locale",
      type: "text",
      required: false,
      index: true,
      admin: {
        description:
          "Locale for field-level comments. Null = document-level (shown in all locales).",
      },
    },
    {
      name: "text",
      type: "textarea",
      required: true,
      label: "Comment",
    },
    {
      name: "mentions",
      type: "array",
      label: "Mentions",
      admin: {
        readOnly: true,
        initCollapsed: true,
      },
      fields: [
        {
          name: "user",
          type: "relationship",
          relationTo: usersSlug,
        },
        {
          name: "userIdSnapshot",
          type: "number",
          admin: { readOnly: true, description: "Original user id captured at mention time." },
        },
        {
          name: "displayNameSnapshot",
          type: "text",
          admin: {
            readOnly: true,
            description: "Display name captured at mention time; used after the user is deleted.",
          },
        },
      ],
    },
    {
      name: "author",
      type: "relationship",
      relationTo: usersSlug,
      label: "Author",
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "isResolved",
      type: "checkbox",
      defaultValue: false,
      label: "Resolved",
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "resolvedBy",
      type: "relationship",
      relationTo: usersSlug,
      label: "Resolved by",
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "resolvedAt",
      type: "date",
      label: "Resolved at",
      admin: {
        position: "sidebar",
      },
    },
    ...(tenantsSlug
      ? [
          {
            name: "tenant",
            type: "relationship" as const,
            relationTo: tenantsSlug,
            index: true,
            label: "Tenant",
            admin: {
              position: "sidebar" as const,
            },
          },
        ]
      : []),
  ],
});
