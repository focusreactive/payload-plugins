import { z } from "zod";

import type { CollectionAddress } from "../../../core/domain/document-address/index.js";

import { DocumentIdSchema } from "./documentId.js";

export const CollectionAddressSchema = z
  .object({
    collection_slug: z.string().nonempty(),
    collection_id: DocumentIdSchema,
  })
  .strict()
  .transform(
    ({ collection_slug, collection_id }): CollectionAddress => ({
      kind: "collection",
      collection: collection_slug,
      id: collection_id,
    })
  );
