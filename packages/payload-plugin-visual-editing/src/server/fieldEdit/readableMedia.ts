import type { CollectionSlug } from "payload";

import type { SignedInRequest } from "./draftField.js";

import { callerOf, idOfCollection } from "../storedDocument.js";

export const readableMediaIdOf = async (
  { payload, user }: SignedInRequest,
  collection: string,
  postedId: string
): Promise<number | string | null> => {
  const id = idOfCollection(payload, collection, postedId);
  if (id === null) return null;
  const reader = await callerOf(payload, user);
  const media = await reader.findByIDOrNull({
    collection: collection as CollectionSlug,
    context: { visualEditing: false },
    depth: 0,
    id,
  });
  return media === null ? null : id;
};
