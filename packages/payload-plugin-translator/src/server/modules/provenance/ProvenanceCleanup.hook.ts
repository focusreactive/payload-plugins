import type { CollectionAfterDeleteHook } from "payload";

import type { TranslatorGuard } from "../../shared/access/index.js";
import type { ManagedCollectionsConfig } from "./Provenance.shapes.js";
import type { ProvenanceStoreFactory } from "./Provenance.store.js";

/** Best-effort, in its own transaction, so cleanup can never roll back the user's delete. */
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

/** The sidecar is never in `managedSlugs`, so its own deletes are never hooked. */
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
