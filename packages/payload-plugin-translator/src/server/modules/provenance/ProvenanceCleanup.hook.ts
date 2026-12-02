import type { CollectionAfterDeleteHook } from "payload";

import type { TranslatorGuard } from "../../shared/access/index.js";
import type { ManagedCollectionsConfig } from "./Provenance.shapes.js";
import type { ProvenanceStoreFactory } from "./Provenance.store.js";

/**
 * Build the `afterDelete` hook that cascade-deletes a document's provenance rows.
 *
 * Best-effort by design: the store's delete runs in its own transaction (the store does not thread
 * `req`), and any failure is swallowed and logged — so cleanup can never roll back or fail the user's
 * document delete. `id` is `number | string`, so it is stringified to match the stored `documentId`.
 */
export function makeProvenanceCleanupHook(
  guard: TranslatorGuard,
  storeFactory: ProvenanceStoreFactory
): CollectionAfterDeleteHook {
  return guard.hook<CollectionAfterDeleteHook>(async ({ id, collection, req }) => {
    try {
      const store = storeFactory(req.payload);
      await store.deleteByDocument(collection.slug, String(id));
    } catch (error) {
      req.payload.logger.error({
        err: error,
        collection: collection.slug,
        documentId: String(id),
        msg: "translator: failed to clean up provenance records after document delete",
      });
    }
  });
}

/**
 * Attach the provenance cleanup hook to every managed (translatable) collection on `config`, appending
 * to any consumer-supplied `afterDelete` array. The sidecar collection is never in `managedSlugs`, so
 * it is never hooked (no recursion).
 */
export function injectProvenanceCleanup(
  config: ManagedCollectionsConfig,
  guard: TranslatorGuard,
  managedSlugs: Set<string>,
  storeFactory: ProvenanceStoreFactory
): void {
  const hook = makeProvenanceCleanupHook(guard, storeFactory);
  for (const collection of config.collections ?? []) {
    if (!managedSlugs.has(collection.slug)) continue;
    collection.hooks ??= {};
    collection.hooks.afterDelete = [...(collection.hooks.afterDelete ?? []), hook];
  }
}
