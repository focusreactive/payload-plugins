import { system } from "@focus-reactive/payload-plugin-guard";
import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from "payload";

import { extractPageText } from "@/collections/Page/extractPageText";
import type { Page } from "@/payload-types";
import { deleteEmbedding } from "@/lib/search/dbOperations";
import { indexInEveryLocale } from "@/lib/search/indexInEveryLocale";
import { vectorPool } from "@/lib/search/vectorPool";

const DEPTH_FOR_RELATED_TEXT = 1;

export const indexPageEmbedding: CollectionAfterChangeHook<Page> = async ({
  doc,
  operation,
  req,
}) => {
  // nested-docs re-saves every new page as an update (resaveSelfAfterCreate), and that update indexes it.
  if (operation === "create") {
    return doc;
  }
  if (doc._status !== "published") {
    return doc;
  }
  if (req.context?.skipEmbedding) {
    return doc;
  }

  const pages = system(req, "read a published page to index it for the site search", ["page"]);
  await indexInEveryLocale({
    collection: "page",
    documentId: doc.id,
    req,
    textIn: async (locale) => {
      const page = await pages.findByIDOrNull({
        collection: "page",
        depth: DEPTH_FOR_RELATED_TEXT,
        id: doc.id,
        locale,
      });
      return page?._status === "published" && !page._abVariantOf ? extractPageText(page) : null;
    },
  });

  return doc;
};

export const deletePageEmbedding: CollectionAfterDeleteHook<Page> = async ({ doc, req }) => {
  try {
    await deleteEmbedding({
      collection: "page",
      documentId: String(doc.id),
      pool: vectorPool(req.payload),
    });
  } catch (error) {
    req.payload.logger.error({ error }, "Failed to delete page embedding");
  }

  return doc;
};
