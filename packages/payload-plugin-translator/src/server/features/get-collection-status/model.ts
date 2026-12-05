import { z } from "zod";
import type { CollectionSlug } from "payload";

/**
 * Input validation schema
 */
export const GetCollectionStatusInputSchema = z.object({
  collection_slug: z.string().nonempty(),
});

/**
 * Handler configuration
 */
export type GetCollectionStatusConfig = {
  availableCollections: Set<CollectionSlug>;
  failedWindowMs: number;
};
