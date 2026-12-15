import { z } from "zod";

export const RUNNER_CANNOT_RETRY = "This runner cannot put a run back on the queue.";

export const CollectionRetryInputSchema = z.object({
  collection_slug: z.string().nonempty(),
});
