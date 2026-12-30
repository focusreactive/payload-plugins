import {
  appendVersionToQueryKey,
  type CollectionSlug,
  type PayloadRequest,
  type Where,
} from "payload";
import { hasDraftsEnabled } from "payload/shared";

export interface FindStoredOptions {
  collection: string;
  where: Where;
  draft?: boolean;
}

export const findStored = async (
  req: PayloadRequest,
  { collection, where, draft = false }: FindStoredOptions
): Promise<Record<string, unknown>[]> => {
  const slug = collection as CollectionSlug;
  const config = req.payload.collections[slug]?.config;
  if (!config) {
    throw new TypeError(`[guard] findStored(): no collection "${collection}"`);
  }
  const notInTrash: Where = config.trash
    ? { and: [where, { deletedAt: { exists: false } }] }
    : where;
  // security-allow payload-db: reads what is stored, without the afterRead hooks of the project
  const { db } = req.payload;
  const options = { collection: slug, limit: 0, pagination: false, req };
  const { docs } =
    draft && hasDraftsEnabled(config)
      ? await db.queryDrafts({ ...options, where: appendVersionToQueryKey(notInTrash) })
      : await db.find({ ...options, where: notInTrash });
  return docs as unknown as Record<string, unknown>[];
};
