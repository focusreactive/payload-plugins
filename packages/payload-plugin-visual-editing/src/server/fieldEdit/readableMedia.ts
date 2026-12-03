import type { CollectionSlug } from "payload";

import type { SignedInRequest } from "./draftField.js";

import { NotFound } from "payload";

import { callerOf, idOfCollection } from "../storedDocument.js";

export const readableMediaIdOf = async (
  { payload, user }: SignedInRequest,
  collection: string,
  postedId: string
): Promise<number | string | null> => {
  const id = idOfCollection(payload, collection, postedId);
  if (id === null) return null;
  const reader = await callerOf(payload, user);
  try {
    await reader.findByID({
      collection: collection as CollectionSlug,
      context: { visualEditing: false },
      depth: 0,
      id,
    });
    return id;
  } catch (error) {
    if (error instanceof NotFound) return null;
    throw error;
  }
};
