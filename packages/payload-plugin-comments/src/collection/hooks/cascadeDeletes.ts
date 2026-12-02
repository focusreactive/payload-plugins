import type { HookArgs, HookTools } from "@focus-reactive/payload-plugin-guard";
import type {
  CollectionAfterDeleteHook,
  CollectionBeforeDeleteHook,
  CollectionSlug,
  Where,
} from "payload";
import {
  CASCADE_BATCH,
  COMMENT_READS_COLLECTION_SLUG,
  DEFAULT_COLLECTION_SLUG,
} from "../../constants";

const deleteWhere = async (
  system: HookTools["system"],
  reason: string,
  collection: CollectionSlug,
  where: Where
) => {
  const owned = system(reason);
  for (;;) {
    const { docs } = await owned.find({ collection, where, limit: CASCADE_BATCH, depth: 0 });
    if (docs.length === 0) return;
    for (const doc of docs) {
      await owned.delete({ collection, id: (doc as { id: number | string }).id });
    }
  }
};

export const deleteCommentReads = async ({ id, system }: HookArgs<CollectionBeforeDeleteHook>) => {
  await deleteWhere(
    system,
    "remove the read markers of a deleted comment",
    COMMENT_READS_COLLECTION_SLUG,
    { comment: { equals: id } }
  );
};

export const deleteUserCommentReads = async ({
  id,
  system,
}: HookArgs<CollectionBeforeDeleteHook>) => {
  await deleteWhere(
    system,
    "remove the read markers of a deleted user",
    COMMENT_READS_COLLECTION_SLUG,
    { user: { equals: id } }
  );
};

export const deleteDocumentComments = async ({
  id,
  collection,
  system,
}: HookArgs<CollectionAfterDeleteHook>) => {
  await deleteWhere(system, "remove the comments of a deleted document", DEFAULT_COLLECTION_SLUG, {
    and: [{ collectionSlug: { equals: collection.slug } }, { documentId: { equals: Number(id) } }],
  });
};
