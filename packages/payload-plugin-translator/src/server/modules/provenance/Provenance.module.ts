import type { FieldFingerprints } from "../../../core/domain/content-projection/computeFieldFingerprints.js";
import { storedKeyOf } from "../../../core/domain/document-address/index.js";
import type { ProvenanceKey } from "../../../core/domain/provenance/index.js";
import {
  createDismissStalenessRoute,
  createGetDocumentStalenessRoute,
} from "../../features/staleness/index.js";
import type { ConfigModifier } from "../../../types/ConfigModifier.js";
import { BUILT_IN_MODULE_NAMES } from "../plugin-config/builtInNames.js";
import { registerBuiltIn } from "../plugin-config/builtInRegistry.js";
import type { TranslationModule } from "../plugin-config/index.js";
import type { BeforeTranslation, RunTarget } from "../translation-run/index.js";

import type { DocumentStalenessFactory, ProvenanceRecorderFactory } from "./Provenance.wiring.js";

export const PROVENANCE_MODULE = BUILT_IN_MODULE_NAMES.provenance;

const isFingerprints = (recorded: unknown): recorded is FieldFingerprints => {
  if (typeof recorded !== "object" || recorded === null) return false;
  return Object.values(recorded).every((hash) => typeof hash === "string");
};

const receiptKey = (target: RunTarget): ProvenanceKey => {
  return { document: storedKeyOf(target.document), targetLocale: target.targetLocale };
};

type ProvenanceModuleDeps = {
  recorderFactory: ProvenanceRecorderFactory;
  stalenessFactory: DocumentStalenessFactory;
  refuseACollidingSlug: ConfigModifier;
  addTheCollection: ConfigModifier;
  cleanUpOnDelete: (managedSlugs: ReadonlySet<string>) => ConfigModifier;
};

/**
 * The source is fingerprinted before the provider is called and that value is what the receipt
 * records, so a pipeline writing into the document it was handed cannot change the receipt.
 */
export function provenanceModule({
  recorderFactory,
  stalenessFactory,
  refuseACollidingSlug,
  addTheCollection,
  cleanUpOnDelete,
}: ProvenanceModuleDeps): TranslationModule {
  return registerBuiltIn({
    name: PROVENANCE_MODULE,

    setup(ctx, internals) {
      const managedSlugs = internals.managed.collections;
      const config = { managed: internals.managed, stalenessFactory };
      for (const route of createGetDocumentStalenessRoute(config)) ctx.addRoute(route);
      for (const route of createDismissStalenessRoute(config)) ctx.addRoute(route);
      // refuseACollidingSlug first: a collision must leave the host's config untouched.
      internals.addConfigModifier(refuseACollidingSlug);
      internals.addConfigModifier(addTheCollection);
      internals.addConfigModifier(cleanUpOnDelete(managedSlugs));
    },

    hooks: {
      async beforeTranslation(state: BeforeTranslation) {
        const recorder = recorderFactory(state.payload, state.scope);
        const currentFields = recorder.captureFingerprint(state.target.document, state.sourceData);
        if (currentFields === null) return {};

        return { moduleState: { [PROVENANCE_MODULE]: currentFields } };
      },

      async afterSave(state) {
        const fingerprints = state.moduleState[PROVENANCE_MODULE];
        if (!isFingerprints(fingerprints)) return;

        const recorder = recorderFactory(state.payload, state.scope);
        await recorder.record(
          { ...receiptKey(state.target), sourceLocale: state.target.sourceLocale },
          fingerprints,
          state.leaves
        );
      },
    },
  });
}
