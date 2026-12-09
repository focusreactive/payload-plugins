import { type Caller, GuardError } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug } from "payload";

/** One query, not one per id: Payload folds the read rule into the `where`. */
export async function visibleIds(
  caller: Caller,
  collection: CollectionSlug,
  ids: readonly string[]
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const result = await caller.find({
    collection,
    pagination: false,
    depth: 0,
    select: {},
    where: { id: { in: [...ids] } },
  });
  return new Set(result.docs.map((doc) => String(doc.id)));
}

async function updatable(
  caller: Caller,
  collection: CollectionSlug,
  ids: readonly string[]
): Promise<string[]> {
  const answers = await Promise.all(ids.map((id) => caller.can("update", { collection, id })));
  return ids.filter((_, index) => answers[index]);
}

export async function allTranslatableIds(
  caller: Caller,
  collection: CollectionSlug,
  limit: number
): Promise<string[]> {
  const result = await caller.find({ collection, depth: 0, limit, select: {} });
  if (result.totalDocs > limit) {
    throw new GuardError(400, `Select at most ${limit} documents per translation request`);
  }
  return updatable(
    caller,
    collection,
    result.docs.map((doc) => String(doc.id))
  );
}

export async function requireTranslatable(
  caller: Caller,
  collection: CollectionSlug,
  ids: readonly string[]
): Promise<string[]> {
  const unique = [...new Set(ids)];
  const visible = await visibleIds(caller, collection, unique);
  const allowed = await updatable(
    caller,
    collection,
    unique.filter((id) => visible.has(id))
  );
  if (allowed.length !== unique.length) throw new GuardError(403, "Forbidden");
  return allowed;
}
