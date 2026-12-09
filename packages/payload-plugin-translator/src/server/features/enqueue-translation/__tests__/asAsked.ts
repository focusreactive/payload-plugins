import { askOf, type AuthorisedWork } from "../../../shared/access/authorised.js";

/**
 * The work a runner was handed, read back together with what the request asked of it.
 */
export const asAsked = (work: readonly AuthorisedWork[]) => {
  return work.map((each) => ({
    collectionSlug: each.collectionSlug,
    collectionId: each.collectionId,
    sourceLng: each.sourceLng,
    targetLng: each.targetLng,
    ...askOf(each),
  }));
};
