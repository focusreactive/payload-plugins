import type { PayloadRequest } from "payload";

import { documentKeyText } from "../../../core/domain/document-address/index.js";
import { askOf, type AuthorisedWork } from "../../shared/access/authorised.js";
import { DRIFT_CRITERION } from "../../modules/provenance/Provenance.criterion.js";
import type { DocumentStaleness } from "../../modules/provenance/DocumentStaleness.service.js";

const asksForWhatIsBehind = (work: AuthorisedWork): boolean => {
  const { filters = [] } = askOf(work);
  return filters.some((filter) => filter.kind === "rule" && filter.name === DRIFT_CRITERION);
};

/**
 * A pair whose staleness cannot be read stays in `behind`: the run judges it.
 */
export const leaveUpToDate = async (
  work: readonly AuthorisedWork[],
  staleness: Pick<DocumentStaleness, "getStaleness">,
  user: PayloadRequest["user"],
  logger: Pick<PayloadRequest["payload"]["logger"], "warn">
): Promise<{ behind: AuthorisedWork[]; upToDate: AuthorisedWork[] }> => {
  const asking = work.filter(asksForWhatIsBehind);
  const onePerDocument = new Map(asking.map((each) => [documentKeyText(each.document), each]));
  const unmovedLocales = new Map<string, Set<string>>();

  await Promise.all(
    [...onePerDocument].map(async ([key, each]) => {
      const judged = await staleness
        .getStaleness(each.document, each.sourceLng, user)
        .catch((err: unknown) => {
          logger.warn({
            err,
            msg: "translator: staleness unreadable, the document's pairs are queued",
          });
          return [];
        });
      const unmoved = judged.filter(({ changedLeaves }) => changedLeaves?.length === 0);
      unmovedLocales.set(key, new Set(unmoved.map(({ targetLocale }) => targetLocale)));
    })
  );

  const upToDate = asking.filter((each) => {
    return unmovedLocales.get(documentKeyText(each.document))?.has(each.targetLng) ?? false;
  });
  const leftAlone = new Set(upToDate);
  return { behind: work.filter((each) => !leftAlone.has(each)), upToDate };
};
