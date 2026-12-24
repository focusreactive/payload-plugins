import { system } from "@focus-reactive/payload-plugin-guard";
import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from "payload";

import { extractPostText } from "@/collections/Posts/extractPostText";
import type { Post } from "@/payload-types";
import { deleteEmbedding } from "@/lib/search/dbOperations";
import { indexInEveryLocale } from "@/lib/search/indexInEveryLocale";
import { vectorPool } from "@/lib/search/vectorPool";

export const indexPostEmbedding: CollectionAfterChangeHook<Post> = async ({ doc, req }) => {
  if (doc._status !== "published") {
    return doc;
  }

  const posts = system(req, "read a published post to index it for the site search", ["posts"]);
  await indexInEveryLocale({
    collection: "post",
    documentId: doc.id,
    req,
    textIn: async (locale) => {
      const post = await posts.findByIDOrNull({
        collection: "posts",
        depth: 1,
        id: doc.id,
        locale,
      });
      return post?._status === "published" ? extractPostText(post) : null;
    },
  });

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
