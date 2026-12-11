import { storedKeyOf } from "../../../core/domain/document-address/index.js";
import { driftedAddresses } from "../../../core/domain/provenance/index.js";
import type { ProvenanceKey } from "../../../core/domain/provenance/index.js";
import { TranslatorConfigError } from "../../../core/errors/index.js";
import type { Criterion, RunTarget } from "../translation-run/index.js";

import type { ProvenanceRecorderFactory } from "./Provenance.wiring.js";

/**
 * The rule name a filter carries to ask for the leaves whose source has moved.
 */
export const DRIFT_CRITERION = "stale";

const receiptKey = (target: RunTarget): ProvenanceKey => {
  return { document: storedKeyOf(target.document), targetLocale: target.targetLocale };
};

/**
 * Every leaf whose source moved since this locale was last translated. With nothing readable in the
 * receipt it answers every leaf — overwriting reviewed text is the accepted cost of enabling
 * provenance late.
 */
export const driftedLeaves =
  (recorderFactory: ProvenanceRecorderFactory): Criterion =>
  async ({ payload, scope, target, sourceData }) => {
    const recorder = recorderFactory(payload, scope);
    const currentFields = recorder.captureFingerprint(target.document, sourceData);
    if (currentFields === null) {
      throw new TranslatorConfigError(
        `Cannot tell what has moved in "${storedKeyOf(target.document).slug}": the document has no schema here, so the run would translate the whole document instead.`
      );
    }

    const previous = await recorder.lastTranslatedFrom(receiptKey(target));
    if (previous === null) return Object.keys(currentFields);
    return driftedAddresses(previous, currentFields);
  };
