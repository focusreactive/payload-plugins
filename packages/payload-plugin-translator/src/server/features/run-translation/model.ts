import { z } from "zod";

import { JobIdSchema } from "../../shared/index.js";

export const RunInputSchema = z.object({
  id: JobIdSchema,
});

export type RunInput = z.infer<typeof RunInputSchema>;
