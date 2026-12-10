import { z } from "zod";
import type { PayloadRequest } from "payload";

import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types.js";

import { DocumentIdSchema } from "../../shared/index.js";

const NAME_THE_DOCUMENTS =
  "Name the documents to cancel in `collection_id`, or raise `select_all` for the whole collection.";

/**
 * `select_all` stops what the collection has live when the request arrives, so a run queued after
 * the caller last read the list is stopped too.
 */
export const CancelInputSchema = z
  .object({
    collection_slug: z.string().nonempty(),
    collection_id: z.array(DocumentIdSchema).default([]),
    select_all: z.boolean().optional(),
  })
  .refine((input) => input.select_all === true || input.collection_id.length > 0, {
    message: NAME_THE_DOCUMENTS,
    path: ["collection_id"],
  });

export type CancelConfig = {
  managed: ManagedDocuments;
  mayTranslateInBulk(req: PayloadRequest): Promise<boolean>;
  mayManageJobs(req: PayloadRequest): Promise<boolean>;
  maxDocumentsPerRequest: number;
};
