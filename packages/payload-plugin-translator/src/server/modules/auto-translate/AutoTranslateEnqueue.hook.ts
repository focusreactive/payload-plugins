import type { CollectionAfterChangeHook } from "payload";

import { AUTO_TRANSLATE_CUSTOM_KEY } from "../../../core/domain/auto-translate/index";

import { managedDocumentsOf, managedSetOf } from "../../shared/payload/managedDocuments";
import { schemaKeyOf } from "../../shared/payload/schemaKeyOf";

import type { NormalizedAutoTranslatePolicy } from "./AutoTranslate.policy";
import type { AutoTranslateManagedConfig } from "./AutoTranslate.shapes";
import { injectOnce, markAsAutoTranslate } from "./autoTranslateMarker";
import type { EnqueueAfterSaveDeps } from "./EnqueueAfterSave.types";
import { enqueueAfterSave } from "./enqueueAfterSave";

export function makeAutoTranslateHook(deps: EnqueueAfterSaveDeps): CollectionAfterChangeHook {
  return markAsAutoTranslate<CollectionAfterChangeHook>(
    async ({ doc, previousDoc, req, collection }) => {
      await enqueueAfterSave(
        deps,
        { kind: "collection", collection: collection.slug, id: String(doc.id) },
        { doc, previousDoc, req, versions: collection }
      );
      return doc;
    },
    "collection"
  );
}

export function injectAutoTranslateHook(
  config: AutoTranslateManagedConfig,
  enabledSlugs: Set<string>,
  hook: CollectionAfterChangeHook
): void {
  injectOnce(managedDocumentsOf(config, { collections: enabledSlugs, globals: new Set() }), hook);
}

export function propagateAutoTranslateCustom(
  config: AutoTranslateManagedConfig,
  enabledKeys: Set<string>,
  policies: Map<string, NormalizedAutoTranslatePolicy>
): void {
  for (const entry of managedDocumentsOf(config, managedSetOf(config))) {
    const key = schemaKeyOf(entry);
    const policy = enabledKeys.has(key) ? policies.get(key) : undefined;
    if (!policy) continue;
    entry.config.custom = {
      ...(entry.config.custom ?? {}),
      [AUTO_TRANSLATE_CUSTOM_KEY]: policy,
    };
  }
}
