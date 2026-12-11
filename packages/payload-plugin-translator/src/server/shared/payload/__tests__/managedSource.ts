import type { ManagedDocuments } from "../ManagedDocuments.types.js";

export const collectionHeader = { slug: "header", fields: [{ type: "text", name: "c" }] };
export const globalHeader = { slug: "header", fields: [{ type: "text", name: "g" }] };
export const collectionPosts = { slug: "posts", fields: [] };
export const globalFooter = { slug: "footer", fields: [] };
export const globalNotManaged = { slug: "settings", fields: [] };

export const sourceWithBothKinds = {
  collections: [collectionHeader, collectionPosts],
  globals: [globalHeader, globalFooter, globalNotManaged],
};

export const managedBoth: ManagedDocuments = {
  collections: new Set(["header", "posts", "ghost"]),
  globals: new Set(["header", "footer", "missing"]),
};
