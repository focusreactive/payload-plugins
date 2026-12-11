import { z } from "zod";

import type { ViewDocument } from "../../../types/wire/ViewDocuments.js";

export const viewDocumentSchema: z.ZodType<ViewDocument> = z.object({
  id: z.string(),
  title: z.string().nullable(),
});
