import { z } from "zod";
import type { PayloadRequest } from "payload";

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
  countRetryableWith?: {
    mayManageJobs(req: PayloadRequest): Promise<boolean>;
    mayTranslateInBulk(req: PayloadRequest): Promise<boolean>;
  };
};
