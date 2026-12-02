import { z } from "zod";

export const CancelByCollectionInputSchema = z.object({
  collection_slug: z.string().nonempty(),
});

export type CancelByCollectionInput = z.infer<typeof CancelByCollectionInputSchema>;
