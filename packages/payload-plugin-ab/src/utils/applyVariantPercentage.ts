import type { CollectionSlug, PayloadRequest } from "payload";

import { AB_PASS_PERCENTAGE_FIELD } from "../constants";
import type { AbSystem } from "../experiment/context";
import type { VariantPercentageEntry } from "./buildPercentagePlan";

export async function applyVariantPercentage({
  collectionSlug,
  entry,
  isPublish,
  req,
  system,
}: {
  collectionSlug: string;
  entry: VariantPercentageEntry;
  isPublish: boolean;
  req: PayloadRequest;
  system: AbSystem;
}): Promise<void> {
  const { desired, draftPercentage, isDirty, publishedPercentage, variantId } = entry;
  const collection = collectionSlug as CollectionSlug;
  const data = { [AB_PASS_PERCENTAGE_FIELD]: desired } as never;

  const shouldPublish =
    isPublish && publishedPercentage !== null && publishedPercentage !== desired;

  if (shouldPublish && !isDirty) {
    await system.update({ collection, id: variantId, data });
    return;
  }

  if (desired !== draftPercentage) {
    await system.update({ collection, id: variantId, data, draft: true });
  }

  if (!shouldPublish) return;

  // The Local API cannot publish one field without publishing the variant's unpublished draft content, so the published row is patched directly.
  const raw = await req.payload.db.findOne({
    collection: collectionSlug,
    where: { id: { equals: variantId } },
    req,
  });
  if (!raw) return;

  await req.payload.db.updateOne({
    collection: collectionSlug,
    id: variantId,
    data: { ...raw, [AB_PASS_PERCENTAGE_FIELD]: desired },
    req,
  });
}
