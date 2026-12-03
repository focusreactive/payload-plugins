import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from "payload";

import { extractPostText } from "@/collections/Posts/extractPostText";
import { getLocaleFromRequest } from "@/lib/utils/getLocaleFromRequest";
import type { Post } from "@/payload-types";
import { upsertEmbedding, deleteEmbedding } from "@/lib/search/dbOperations";
import { generateEmbedding } from "@/lib/search/generateEmbedding";
import { vectorPool } from "@/lib/search/vectorPool";

export const indexPostEmbedding: CollectionAfterChangeHook<Post> = async ({ doc, req }) => {
  if (doc._status !== "published") {
    return doc;
  }

  try {
    const locale = getLocaleFromRequest(req);
    const text = extractPostText(doc);
    const embedding = await generateEmbedding(text);

    await upsertEmbedding({
      collection: "post",
      documentId: String(doc.id),
      embedding,
      locale,
      pool: vectorPool(req.payload),
    });
  } catch (error) {
    req.payload.logger.error({ error }, "Failed to index post embedding");
  }

  return doc;
};

export const deletePostEmbedding: CollectionAfterDeleteHook<Post> = async ({ doc, req }) => {
  try {
    await deleteEmbedding({
      collection: "post",
      documentId: String(doc.id),
      pool: vectorPool(req.payload),
    });
  } catch (error) {
    req.payload.logger.error({ error }, "Failed to delete post embedding");
  }

  return doc;
};
