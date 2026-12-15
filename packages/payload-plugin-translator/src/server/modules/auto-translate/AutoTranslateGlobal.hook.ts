import type { GlobalAfterChangeHook } from "payload";

import { managedDocumentsOf } from "../../shared/payload/managedDocuments";

import type { AutoTranslateManagedConfig } from "./AutoTranslate.shapes";
import { injectOnce, markAsAutoTranslate } from "./autoTranslateMarker";
import type { EnqueueAfterSaveDeps } from "./EnqueueAfterSave.types";
import { enqueueAfterSave } from "./enqueueAfterSave";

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
