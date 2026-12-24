import type { CollectionSlug } from "payload";
import type { ResolvedPagesConfig } from "../../config/resolvePagesConfig";
import type { Lookup } from "../../types/lookup";
import { formatPageRef } from "../../utils/page/formatPageRef";

export const MAX_PAGES_PER_COLLECTION = 10_000;

// Read as the caller, so a user sees analytics only for pages they may read.
export async function getExistingPageRefs(
  { req, caller }: Lookup,
  config: ResolvedPagesConfig
): Promise<Set<string>> {
  const refs = new Set<string>(config.syntheticRefs);

  for (const { slug, publishedOnly } of config.collections) {
    const collection = req.payload.collections[slug as CollectionSlug];
    if (!collection) continue;
    const drafts = Boolean(collection.config.versions?.drafts);
    const { docs } = await caller.find({
      collection: slug as CollectionSlug,
      depth: 0,
      limit: MAX_PAGES_PER_COLLECTION,
      select: { id: true },
      ...(publishedOnly && drafts ? { where: { _status: { equals: "published" } } } : {}),
    } as never);

    if (docs.length === MAX_PAGES_PER_COLLECTION) {
      req.payload.logger.warn(
        `[analytics] ${slug} has more than ${MAX_PAGES_PER_COLLECTION} pages; the rest are left out of page analytics`
      );
    }
    for (const doc of docs as Array<{ id: string | number }>) refs.add(formatPageRef(slug, doc.id));
  }

  return refs;
}
