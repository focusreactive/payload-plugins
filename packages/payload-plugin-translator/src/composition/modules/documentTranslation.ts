import { sourceFingerprinter } from "../../core/domain/content-projection/sourceFingerprinter.js";
import { translatableTextPresence } from "../../core/domain/content-projection/holdsTranslatableText.js";
import { collectionsThatCanHoldText } from "../../server/features/_lib/index.js";
import { createTranslationRoutes } from "../../server/features/createTranslationRoutes.js";
import { BUILT_IN_MODULE_NAMES } from "../../server/modules/plugin-config/builtInNames.js";
import { registerBuiltIn } from "../../server/modules/plugin-config/builtInRegistry.js";
import {
  MANAGE_JOBS,
  PUBLISH,
  TRANSLATE_IN_BULK,
} from "../../server/modules/plugin-config/rights.js";
import type { TranslationModule } from "../../server/modules/plugin-config/index.js";

/**
 * The document-translation API — queue a run, start it now, cancel it, read its status.
 *
 * @since 1.0.0
 */
export function documentTranslation(): TranslationModule {
  return registerBuiltIn({
    name: BUILT_IN_MODULE_NAMES.documentTranslation,
    rightsFromAccess: (access) => ({
      translateInBulk: access.translateInBulk,
      publish: access.publish,
      manageJobs: access.manageJobs,
    }),
    setup(ctx, internals) {
      const routes = createTranslationRoutes({
        taskRunnerFactory: internals.taskRunnerFactory,
        runRecordStoreFactory: internals.runRecordStoreFactory,
        collectionConfig: {
          availableCollections: new Set(internals.collections.map((collection) => collection.slug)),
        },
        schemaMap: internals.schemaMap,
        holdsText: translatableTextPresence(internals.schemaMap, internals.walk),
        canHoldText: collectionsThatCanHoldText(internals.schemaMap),
        state: {
          fingerprintOf: sourceFingerprinter(internals.schemaMap, internals.walk),
          ...(internals.provenance ? { provenance: internals.provenance } : {}),
        },
        checks: {
          mayPublish: ctx.rightCheck(PUBLISH),
          mayTranslateInBulk: ctx.rightCheck(TRANSLATE_IN_BULK),
          mayManageJobs: ctx.rightCheck(MANAGE_JOBS),
        },
        settings: internals.settings,
      });
      for (const route of routes) ctx.addRoute(route);
    },
  });
}
