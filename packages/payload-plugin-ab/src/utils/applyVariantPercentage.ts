import type { CollectionSlug, RequestContext } from "payload";

import { AB_PASS_PERCENTAGE_FIELD } from "../constants";
import type { AbSystem } from "../experiment/context";
import type { VariantPercentageEntry } from "./buildPercentagePlan";

export async function applyVariantPercentage({
  collectionSlug,
  entry,
  isPublish,
  system,
  context,
}: {
  collectionSlug: string;
  entry: VariantPercentageEntry;
  isPublish: boolean;
  system: AbSystem;
  context: RequestContext;
}): Promise<void> {
  const { desired, draftPercentage, isDirty, publishedPercentage, variantId } = entry;
  const collection = collectionSlug as CollectionSlug;
  const data = { [AB_PASS_PERCENTAGE_FIELD]: desired };

  const shouldPublish =
    isPublish && publishedPercentage !== null && publishedPercentage !== desired;

  if (shouldPublish && !isDirty) {
    await system.update({ collection, id: variantId, data, depth: 0, context });
    return;
  }

  if (desired !== draftPercentage) {
    await system.update({ collection, id: variantId, data, depth: 0, draft: true, context });
  }

  if (shouldPublish) {
    await system.updatePublishedWithoutDraft({ collection, id: variantId, data });
  }
}
