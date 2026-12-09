import { z } from "zod";

import type { ViewDocuments } from "../../../../types/wire/ViewDocuments.js";
import { viewDocumentSchema } from "../../../shared/api/viewDocumentSchema.js";

export const viewDocumentsAnswer: z.ZodType<{ data: ViewDocuments }> = z.object({
  data: z.object({
    total: z.number().int().nonnegative(),
    docs: z.array(viewDocumentSchema).nullable(),
  }),
});

export const foundDocumentsAnswer = z.object({
  docs: z.array(z.record(z.string(), z.unknown())),
});
