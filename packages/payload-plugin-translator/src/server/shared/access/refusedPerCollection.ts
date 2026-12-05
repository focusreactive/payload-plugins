import type { CollectionSlug, PayloadRequest } from "payload";

import { refusedTargets } from "./refusedTargets.js";

type OnADocument = { collectionSlug: CollectionSlug; collectionId: string | number };

function distinctDocumentsByCollection(
  items: readonly OnADocument[]
): Map<CollectionSlug, string[]> {
  const grouped = new Map<CollectionSlug, Set<string>>();
  for (const item of items) {
    const ids = grouped.get(item.collectionSlug) ?? new Set<string>();
    ids.add(String(item.collectionId));
    grouped.set(item.collectionSlug, ids);
  }
  return new Map([...grouped].map(([collection, ids]) => [collection, [...ids]]));
}

export async function refusedPerCollection(
  payload: PayloadRequest["payload"],
  user: PayloadRequest["user"],
  items: readonly OnADocument[]
): Promise<(item: OnADocument) => boolean> {
  const refused = new Map<CollectionSlug, Set<string>>();
  for (const [collection, ids] of distinctDocumentsByCollection(items)) {
    refused.set(collection, await refusedTargets({ payload, collection, ids, user }));
  }
  return (item) => refused.get(item.collectionSlug)?.has(String(item.collectionId)) ?? false;
}
