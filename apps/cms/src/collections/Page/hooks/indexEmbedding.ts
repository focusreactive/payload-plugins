import { system } from "@focus-reactive/payload-plugin-guard";
import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, PayloadRequest } from "payload";

import { extractPageText } from "@/collections/Page/extractPageText";
import { I18N_CONFIG } from "@/lib/config/i18n";
import type { Locale } from "@/lib/types";
import type { Page } from "@/payload-types";
import { upsertEmbedding, deleteEmbedding } from "@/lib/search/dbOperations";
import { generateEmbedding } from "@/lib/search/generateEmbedding";
import { vectorPool } from "@/lib/search/vectorPool";

const DEPTH_FOR_RELATED_TEXT = 1;

async function upsertPageEmbedding({
  locale,
  page,
  req,
}: {
  locale: Locale;
  page: Page;
  req: PayloadRequest;
}): Promise<void> {
  try {
    const embedding = await generateEmbedding(extractPageText(page));

    await upsertEmbedding({
      collection: "page",
      documentId: String(page.id),
      embedding,
      locale,
      pool: vectorPool(req.payload),
    });
  } catch (error) {
    req.payload.logger.error({ error }, "Failed to index page embedding");
  }
}

// Locale fallback lets an edit in one locale change the text of the other locales.
async function reindexPageInEveryLocale({ id, req }: { id: number; req: PayloadRequest }) {
  const pages = system(req, "read a published page to index it for the site search", ["page"]);
  for (const { code: locale } of I18N_CONFIG.locales) {
    const page = await pages.findByIDOrNull({
      collection: "page",
      depth: DEPTH_FOR_RELATED_TEXT,
      id,
      locale,
    });

    if (page?._status === "published" && !page._abVariantOf) {
      await upsertPageEmbedding({ locale, page, req });
    }
  }
}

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

  await reindexPageInEveryLocale({ id: doc.id, req });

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
