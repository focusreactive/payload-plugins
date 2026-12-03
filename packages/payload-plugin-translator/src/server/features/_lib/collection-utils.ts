import type { CollectionSlug, Payload, PayloadRequest } from "payload";

import { enforcedAtTheRead } from "../../shared/payload/enforcedAtTheRead.js";
import type { TaskRunner } from "../../modules/task-runner/index.js";

/**
 * Checks if collection is available for translation
 */
export function isCollectionAvailable(
  collectionSlug: string,
  availableCollections: Set<CollectionSlug>
): CollectionSlug | null {
  return availableCollections.has(collectionSlug) ? collectionSlug : null;
}

/**
 * Gets all document IDs from a collection (for select_all option)
 */
export async function getAllCollectionIds(
  payload: Payload,
  collectionSlug: CollectionSlug,
  user: Record<string, unknown> | null = null
): Promise<string[]> {
  const result = await payload.find({
    collection: collectionSlug,
    pagination: false,
    depth: 0,
    select: { id: true },
    ...enforcedAtTheRead(user),
  });
  return result.docs.map((doc) => String(doc.id));
}

/**
 * One query however many ids: Payload folds a read rule into the query rather than answering per
 * document (`collections/operations/find.js`).
 */
export async function visibleIds(
  payload: Payload,
  collectionSlug: CollectionSlug,
  ids: readonly string[],
  user: Record<string, unknown> | null
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();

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

/** `orphaned`: the document no longer exists. `hidden`: it exists and the caller cannot read it. */
export type DocumentAccess = "visible" | "orphaned" | "hidden";

/**
 * The second read runs with full rights and only for the ids the caller could not see, so work
 * queued for a deleted document stays cancellable.
 */
export async function documentAccess(
  payload: Payload,
  collectionSlug: CollectionSlug,
  ids: readonly string[],
  user: Record<string, unknown> | null
): Promise<(id: string) => DocumentAccess> {
  const visible = await visibleIds(payload, collectionSlug, ids, user);
  const existing = await visibleIds(
    payload,
    collectionSlug,
    ids.filter((id) => !visible.has(id)),
    null
  );
  return (id) => {
    if (visible.has(id)) return "visible";
    if (existing.has(id)) return "hidden";
    return "orphaned";
  };
}

/**
 * Access to the document behind each requested job. A job id missing from the answer is not a job
 * of any managed collection. Finished jobs are looked at too, so a run that gave up stays
 * cancellable.
 */
export async function jobDocumentAccess(
  runner: TaskRunner,
  availableCollections: Set<CollectionSlug>,
  jobIds: readonly string[],
  { payload, user }: Pick<PayloadRequest, "payload" | "user">
): Promise<Map<string, DocumentAccess>> {
  const requested = new Set(jobIds);
  const perCollection = await Promise.all(
    [...availableCollections].map(async (collectionSlug) => {
      const tasks = (await runner.findByCollection(collectionSlug)).filter((task) =>
        requested.has(task.id)
      );
      const documentIds = [...new Set(tasks.map((task) => String(task.input.collectionId)))];
      const accessOf = await documentAccess(payload, collectionSlug, documentIds, user);
      return tasks.map((task) => [task.id, accessOf(String(task.input.collectionId))] as const);
    })
  );
  return new Map(perCollection.flat());
}
