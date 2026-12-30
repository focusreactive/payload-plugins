import type { PayloadRequest } from "payload";

import { AB_PENDING_CONTEXT_KEY, AB_PREVIOUS_PARENTS_CONTEXT_KEY } from "../constants";
import type { VariantPercentageEntry } from "./buildPercentagePlan";

export type DocumentId = number | string;

/** What a hook leaves on the request about one document for a later hook of the same save. */
export const requestNote = <T>(contextKey: string) => {
  const keyOf = (collection: string, id: DocumentId) => `${contextKey}:${collection}:${String(id)}`;
  return {
    save: (req: PayloadRequest, collection: string, id: DocumentId, note: T) => {
      req.context[keyOf(collection, id)] = note;
    },
    read: (req: PayloadRequest, collection: string, id: DocumentId) =>
      req.context[keyOf(collection, id)] as T | undefined,
    take: (req: PayloadRequest, collection: string, id: DocumentId) => {
      const key = keyOf(collection, id);
      const note = req.context[key] as T | undefined;
      req.context[key] = undefined;
      return note;
    },
  };
};

export const pendingEntries =
  requestNote<readonly VariantPercentageEntry[]>(AB_PENDING_CONTEXT_KEY);

export const previousParents = requestNote<readonly DocumentId[]>(AB_PREVIOUS_PARENTS_CONTEXT_KEY);
