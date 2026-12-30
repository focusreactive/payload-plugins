import type { PayloadRequest } from "payload";

import { AB_PENDING_CONTEXT_KEY } from "../constants";
import type { VariantPercentageEntry } from "./buildPercentagePlan";

const keyOf = (collection: string, id: number | string) =>
  `${AB_PENDING_CONTEXT_KEY}:${collection}:${String(id)}`;

export const pendingEntries = {
  save: (
    req: PayloadRequest,
    collection: string,
    id: number | string,
    entries: readonly VariantPercentageEntry[]
  ) => {
    req.context[keyOf(collection, id)] = entries;
  },
  take: (req: PayloadRequest, collection: string, id: number | string) => {
    const key = keyOf(collection, id);
    const entries = req.context[key] as readonly VariantPercentageEntry[] | undefined;
    req.context[key] = undefined;
    return entries ?? [];
  },
};
