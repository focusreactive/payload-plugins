import { z } from "zod";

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
  availableCollections: ReadonlySet<string>;
  failedWindowMs: number;
};
