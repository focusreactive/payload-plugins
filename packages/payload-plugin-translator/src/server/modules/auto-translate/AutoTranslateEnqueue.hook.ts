import type { CollectionAfterChangeHook } from "payload";

import { AUTO_TRANSLATE_CUSTOM_KEY } from "../../../core/domain/auto-translate/index.js";

import { managedDocumentsOf } from "../../shared/payload/managedDocuments.js";

import type { NormalizedAutoTranslatePolicy } from "./AutoTranslate.policy.js";
import type { AutoTranslateManagedConfig } from "./AutoTranslate.shapes.js";
import { enqueueAfterSave, type EnqueueAfterSaveDeps } from "./enqueueAfterSave.js";

type MarkedHook = CollectionAfterChangeHook & { __translatorAutoTranslate?: boolean };

export function makeAutoTranslateHook(deps: EnqueueAfterSaveDeps): CollectionAfterChangeHook {
  const hook: MarkedHook = async ({ doc, previousDoc, req, collection }) => {
    await enqueueAfterSave(
      deps,
      { kind: "collection", collection: collection.slug, id: String(doc.id) },
      { doc, previousDoc, req, versions: collection }
    );
    return doc;
  };

  hook.__translatorAutoTranslate = true;
  return hook;
}

const enabledCollectionsOf = (config: AutoTranslateManagedConfig, enabledSlugs: Set<string>) => {
  return managedDocumentsOf(config, { collections: enabledSlugs, globals: new Set() }).flatMap(
    (entry) => (entry.kind === "collection" ? [entry.config] : [])
  );
};

export function injectAutoTranslateHook(
  config: AutoTranslateManagedConfig,
  enabledSlugs: Set<string>,
  hook: CollectionAfterChangeHook
): void {
  for (const collection of enabledCollectionsOf(config, enabledSlugs)) {
    collection.hooks ??= {};
    collection.hooks.afterChange ??= [];
    const alreadyInjected = collection.hooks.afterChange.some(
      (existing) => (existing as MarkedHook).__translatorAutoTranslate === true
    );
    if (!alreadyInjected) collection.hooks.afterChange.push(hook);
  }
}

export function propagateAutoTranslateCustom(
  config: AutoTranslateManagedConfig,
  enabledSlugs: Set<string>,
  policies: Map<string, NormalizedAutoTranslatePolicy>
): void {
  for (const collection of enabledCollectionsOf(config, enabledSlugs)) {
    const policy = policies.get(collection.slug);
    if (!policy) continue;
    collection.custom = {
      ...(collection.custom ?? {}),
      [AUTO_TRANSLATE_CUSTOM_KEY]: policy,
    };
  }
}
