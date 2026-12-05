import type { CollectionSlug, Payload } from "payload";

import { enforcedAtTheRead } from "./enforcedAtTheRead.js";

/**
 * The ids of the documents in `collection` that `user` may read, at most `mostIds` of them, with
 * how many there are in all — so a caller asking for more than it may have is told the real number
 * without the rows being read. With no `user` the read is unchecked.
 */
export async function getAllCollectionIds(
  payload: Payload,
  collectionSlug: CollectionSlug,
  user: Record<string, unknown> | null,
  mostIds: number
): Promise<{ ids: string[]; total: number }> {
  // security-allow local-api: enforcedAtTheRead puts the caller on the read, so the host's own read rule decides what comes back
  const result = await payload.find({
    collection: collectionSlug,
    limit: mostIds,
    depth: 0,
    select: { id: true },
    ...enforcedAtTheRead(user),
  });
  return { ids: result.docs.map((doc) => String(doc.id)), total: result.totalDocs };
}

/**
 * Which of `ids` the reader may see: Payload folds the host's `read` rule into the query rather than
 * answering per document (`collections/operations/find.js`), so one `find` answers for all of them.
 */
export async function visibleIds(
  payload: Payload,
  collectionSlug: CollectionSlug,
  ids: readonly string[],
  user: Record<string, unknown> | null
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();

  // security-allow local-api: enforcedAtTheRead puts the caller on the read, so the host's own read rule decides what comes back
  const result = await payload.find({
    collection: collectionSlug,
    pagination: false,
    depth: 0,
    select: { id: true },
    where: { id: { in: [...ids] } },
    ...enforcedAtTheRead(user),
  });
  return new Set(result.docs.map((doc) => String(doc.id)));
}
