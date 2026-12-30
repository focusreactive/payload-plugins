import type { CollectionSlug, RequestContext, TypedLocale } from "payload";

import { AB_PASS_PERCENTAGE_FIELD } from "../constants";
import type { AbSystem } from "../experiment/context";
import type { VariantPercentageEntry } from "./buildPercentagePlan";

export async function applyVariantPercentage({
  collectionSlug,
  entry,
  isPublish,
  system,
  context,
  locale,
}: {
  collectionSlug: string;
  entry: VariantPercentageEntry;
  isPublish: boolean;
  system: AbSystem;
  context: RequestContext;
  /** The locale to validate the variant in; the one of the request may have no translation of it. */
  locale?: string;
}): Promise<void> {
  const { desired, draftPercentage, isDirty, publishedPercentage, variantId } = entry;
  const collection = collectionSlug as CollectionSlug;
  const inLocale = locale ? { locale: locale as TypedLocale } : {};
  const data = { [AB_PASS_PERCENTAGE_FIELD]: desired };

  const shouldPublish =
    isPublish && publishedPercentage !== null && publishedPercentage !== desired;

  if (shouldPublish && !isDirty) {
    await system.update({ collection, id: variantId, data, depth: 0, ...inLocale, context });
    return;
  }

  if (desired !== draftPercentage) {
    await system.update({
      collection,
      id: variantId,
      data,
      depth: 0,
      ...inLocale,
      draft: true,
      context,
    });
  }

  if (shouldPublish) {
    await system.updatePublishedWithoutDraft({ collection, id: variantId, data });
  }
}
