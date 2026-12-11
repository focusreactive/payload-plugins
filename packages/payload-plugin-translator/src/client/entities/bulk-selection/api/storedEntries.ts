import { z } from "zod";

import { viewDocumentSchema } from "../../../shared/api/viewDocumentSchema.js";
import type { SelectionEntry } from "../model/SelectionEntry.types.js";

const storedEntries = z.array(viewDocumentSchema);

export function parseStoredEntries(text: string): readonly SelectionEntry[] | null {
  try {
    const parsed = storedEntries.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
