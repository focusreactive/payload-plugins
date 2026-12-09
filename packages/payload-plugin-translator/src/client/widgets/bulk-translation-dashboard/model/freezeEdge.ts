import type { ChangeKind, FreezeEdge, SelectAllMode } from "./tickChanges.types.js";

type EdgeRequest = {
  before: SelectAllMode;
  after: SelectAllMode;
  change: ChangeKind;
  totalDocs: number | undefined;
  limit: number;
};

export function freezeEdge({ before, after, change, totalDocs, limit }: EdgeRequest): FreezeEdge {
  if (before !== "allAvailable" && after === "allAvailable") {
    if (typeof totalDocs !== "number") return "none";
    return totalDocs <= limit ? "start" : "refuse";
  }
  if (before === "allAvailable" && after !== "allAvailable" && change === "ticks") {
    return "withdraw";
  }
  return "none";
}
