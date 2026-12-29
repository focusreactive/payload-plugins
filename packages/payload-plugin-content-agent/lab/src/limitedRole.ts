import type { Access, CollectionConfig, FieldAccess } from "payload";
import type { LabSchema } from "./schemas/types";

const isAdmin: Access = ({ req }) => req.user?.role === "admin";
const isAdminField: FieldAccess = ({ req }) => req.user?.role === "admin";
const nobody: FieldAccess = () => false;

// An editor reads these and cannot change them.
const READ_ONLY = new Set(["authors"]);

const Contracts: CollectionConfig = {
  slug: "contracts",
  admin: { useAsTitle: "title" },
  access: { read: isAdmin, create: isAdmin, update: isAdmin, delete: isAdmin },
  fields: [
    { name: "title", type: "text", required: true },
    { name: "price", type: "number" },
  ],
};

const withLimits = (collection: CollectionConfig): CollectionConfig => ({
  ...collection,
  access: {
    ...collection.access,
    ...(READ_ONLY.has(collection.slug) ? { create: isAdmin, update: isAdmin } : {}),
  },
  fields: [
    ...collection.fields,
    // Hidden from the editor, who could write it without seeing it.
    {
      name: "internalNote",
      type: "text",
      defaultValue: "Ask the legal team first",
      access: { read: isAdminField },
    },
    // Filled by the site only, so it is closed for an admin too.
    {
      name: "importedFrom",
      type: "text",
      defaultValue: "seed",
      access: { create: nobody, update: nobody },
    },
  ],
});

/** The schema of a site with roles: a closed collection, a read-only one and closed fields. */
export const limitedSchema = (schema: LabSchema): LabSchema => ({
  ...schema,
  collections: [...schema.collections.map(withLimits), Contracts],
  async seed(payload) {
    // security-allow local-api: seed of the local test site, it runs before any user exists
    await payload.create({
      collection: "contracts",
      data: { title: "Contract with Zephyr Freight", price: 48_000 },
    });

    return schema.seed(payload);
  },
});
