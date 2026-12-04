import { z } from "zod";

import { JobIdSchema } from "../../shared/index.js";

export const MAX_CANCEL_IDS = 100;

export const CancelInputSchema = z.object({
  ids: z.array(JobIdSchema).min(1).max(MAX_CANCEL_IDS),
});

export type CancelInput = z.infer<typeof CancelInputSchema>;
