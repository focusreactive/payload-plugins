import type { CollectionSlug } from "../../../../types/wire/primitives.js";
import type { UserId } from "../model/SelectionEntry.types.js";

const all = ["bulk-selection"] as const;

export const bulkSelectionKeys = {
  of: (userId: UserId | null, collection: CollectionSlug) => [...all, userId, collection] as const,
  scope: (userId: UserId | null, collection: CollectionSlug) =>
    `bulk-selection:${userId ?? ""}:${collection}`,
};
