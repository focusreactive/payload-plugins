import { sourceFingerprinter } from "../../core/domain/content-projection/sourceFingerprinter.js";
import { translatableTextPresence } from "../../core/domain/content-projection/holdsTranslatableText.js";
import { collectionsThatCanHoldText } from "../../server/features/_lib/index.js";
import { createTranslationRoutes } from "../../server/features/createTranslationRoutes.js";
import { TranslatorConfigError } from "../../core/errors/index.js";
import type { DocumentTranslationAccess } from "../../types/DocumentTranslationAccess.types.js";
import { BUILT_IN_MODULE_NAMES } from "../../server/modules/plugin-config/builtInNames.js";
import { registerBuiltIn } from "../../server/modules/plugin-config/builtInRegistry.js";
import {
  MANAGE_JOBS,
  PUBLISH,
  TRANSLATE_IN_BULK,
} from "../../server/modules/plugin-config/rights.js";
import type { TranslationModule } from "../../server/modules/plugin-config/index.js";

const RIGHTS = [
  "translateInBulk",
  "publish",
  "manageJobs",
] as const satisfies readonly (keyof DocumentTranslationAccess)[];

function ownRightsOf(access: DocumentTranslationAccess | undefined) {
  const unanswered = RIGHTS.filter((right) => typeof access?.[right] !== "function");
  if (!access || unanswered.length > 0) {
    throw new TranslatorConfigError(
      "payload-plugin-translator: `documentTranslation({ access })` answers its rights with a " +
        `gate each, and these are unanswered: ${unanswered.join(", ")}. The plugin's own ` +
        "`access` answers `translate` only."
    );
  }
  return Object.freeze(Object.fromEntries(RIGHTS.map((right) => [right, access[right]])));
}

/**
 * The document-translation API — queue a run, start it now, cancel it, read its status.
 *
 * `access` is required and has no default: it answers the three rights this module asks, so a
 * host decides each one where the module is listed.
 *
 * @since 1.0.0
 */
export function documentTranslation(options: {
  access: DocumentTranslationAccess;
}): TranslationModule {
  return registerBuiltIn({
    name: BUILT_IN_MODULE_NAMES.documentTranslation,
    rights: ownRightsOf(options?.access),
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
