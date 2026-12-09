import { tooManyLine } from "./freezeLine.js";
import type { SelectAllMode } from "./tickChanges.types.js";

type OverLimit = { selectAll: SelectAllMode; totalDocs: number | undefined; limit: number };

export function overLimitLine({ selectAll, totalDocs, limit }: OverLimit): string | null {
  if (selectAll !== "allAvailable" || typeof totalDocs !== "number" || totalDocs <= limit) {
    return null;
  }
  return tooManyLine(totalDocs, limit);
}
