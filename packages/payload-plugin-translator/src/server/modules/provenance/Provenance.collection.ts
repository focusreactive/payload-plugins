import type { CollectionConfig } from "payload";

import type { TranslatorGuard } from "../../shared/access/index.js";

import type { ManagedCollectionsConfig } from "./Provenance.shapes.js";

export const DEFAULT_PROVENANCE_SLUG = "translator-provenance";

/**
 * Provenance sidecar collection. Only `text`/`date` fields and one composite index, so the same
 * config works on Postgres, SQLite and Mongo; the unique `(collectionSlug, documentId, targetLocale)`
 * index is the upsert key.
 *
 * Its access comes from the project's policy; every write is locked to the plugin's own code.
 */
export function makeProvenanceCollection(
  guard: TranslatorGuard,
  slug: string = DEFAULT_PROVENANCE_SLUG
): CollectionConfig {
  return guard.collection({
    slug,
    locked: ["create", "update", "delete"],
    admin: { hidden: true },
    fields: [
      { name: "collectionSlug", type: "text", required: true, index: true },
      { name: "documentId", type: "text", required: true, index: true },
      { name: "targetLocale", type: "text", required: true },
      { name: "sourceLocale", type: "text", required: true },
      { name: "sourceFingerprint", type: "text", required: true },
      { name: "translatedAt", type: "date", required: true },
      { name: "dismissedFingerprint", type: "text" },
    ],
    indexes: [{ fields: ["collectionSlug", "documentId", "targetLocale"], unique: true }],
  });
}

export function registerProvenanceCollection(
  host: ManagedCollectionsConfig,
  guard: TranslatorGuard,
  slug: string
): void {
  host.collections = [...(host.collections ?? []), makeProvenanceCollection(guard, slug)];
}
