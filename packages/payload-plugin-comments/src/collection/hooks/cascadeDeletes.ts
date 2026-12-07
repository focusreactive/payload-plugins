import type { HookArgs } from "@focus-reactive/payload-plugin-guard";
import type { CollectionAfterDeleteHook, CollectionBeforeDeleteHook, Where } from "payload";
import {
  CASCADE_BATCH,
  COMMENT_READS_COLLECTION_SLUG,
  DEFAULT_COLLECTION_SLUG,
} from "../../constants";

export const deleteCommentReads = async ({ id, system }: HookArgs<CollectionBeforeDeleteHook>) => {
  await system("remove the read markers of a deleted comment").deleteRows({
    collection: COMMENT_READS_COLLECTION_SLUG,
    where: { comment: { equals: id } },
  });
};

export const deleteUserCommentReads = async ({
  id,
  system,
}: HookArgs<CollectionBeforeDeleteHook>) => {
  await system("remove the read markers of a deleted user").deleteRows({
    collection: COMMENT_READS_COLLECTION_SLUG,
    where: { user: { equals: id } },
  });
};

export const deleteDocumentComments = async ({
  id,
  collection,
  system,
}: HookArgs<CollectionAfterDeleteHook>) => {
  const owned = system("remove the comments of a deleted document and their read markers");
  const where: Where = {
    and: [{ collectionSlug: { equals: collection.slug } }, { documentId: { equals: Number(id) } }],
  };
  for (;;) {
    const { docs } = await owned.find({
      collection: DEFAULT_COLLECTION_SLUG,
      where,
      limit: CASCADE_BATCH,
      depth: 0,
      select: {},
    });
    if (docs.length === 0) return;
    const ids = docs.map((doc) => (doc as { id: number | string }).id);
    await owned.deleteRows({
      collection: COMMENT_READS_COLLECTION_SLUG,
      where: { comment: { in: ids } },
    });
    await owned.deleteRows({ collection: DEFAULT_COLLECTION_SLUG, where: { id: { in: ids } } });
  }
};
