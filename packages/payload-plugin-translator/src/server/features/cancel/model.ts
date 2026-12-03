import { z } from "zod";
import type { CollectionSlug } from "payload";

import { JobIdSchema } from "../../shared/index.js";

/**
 * Input validation schema for batch cancel.
 */
export const CancelInputSchema = z.object({
  ids: z.array(JobIdSchema).min(1),
});

/**
 * Handler configuration
 */
export type CancelConfig = {
  availableCollections: Set<CollectionSlug>;
};
