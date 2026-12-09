import { tooManyLine } from "./freezeLine.js";

type AddAllScope = {
  grouped: boolean;
  queuing: boolean;
  totalDocs: number | undefined;
  limit: number;
};

export function addAllReason({ grouped, queuing, totalDocs, limit }: AddAllScope): string | null {
  if (grouped) return "Ungroup the list to add all";
  if (queuing) return "Translating the selected documents…";
  if (totalDocs === undefined) return "Counting the documents the list shows…";
  if (totalDocs === 0) return "The list shows no documents";
  return totalDocs > limit ? tooManyLine(totalDocs, limit) : null;
}
