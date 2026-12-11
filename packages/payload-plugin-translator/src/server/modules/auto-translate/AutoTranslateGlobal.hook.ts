import type { GlobalAfterChangeHook } from "payload";

import { managedDocumentsOf } from "../../shared/payload/managedDocuments.js";

import type { AutoTranslateManagedConfig } from "./AutoTranslate.shapes.js";
import { injectOnce, markAsAutoTranslate } from "./autoTranslateMarker.js";
import type { EnqueueAfterSaveDeps } from "./EnqueueAfterSave.types.js";
import { enqueueAfterSave } from "./enqueueAfterSave.js";

export function makeAutoTranslateGlobalHook(deps: EnqueueAfterSaveDeps): GlobalAfterChangeHook {
  return markAsAutoTranslate<GlobalAfterChangeHook>(async ({ doc, previousDoc, req, global }) => {
    await enqueueAfterSave(
      deps,
      { kind: "global", global: global.slug },
      { doc, previousDoc, req, versions: global }
    );
    return doc;
  }, "global");
}

export function injectAutoTranslateGlobalHook(
  config: AutoTranslateManagedConfig,
  enabledSlugs: Set<string>,
  hook: GlobalAfterChangeHook
): void {
  injectOnce(managedDocumentsOf(config, { collections: new Set(), globals: enabledSlugs }), hook);
}
