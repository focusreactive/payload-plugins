import type { PayloadRequest } from "payload";

import { I18N_CONFIG } from "@/lib/config/i18n";
import type { Locale } from "@/lib/types";

import { upsertEmbedding } from "./dbOperations";
import { generateEmbedding } from "./generateEmbedding";
import type { SearchCollection } from "./types";
import { vectorPool } from "./vectorPool";

interface IndexInEveryLocaleParams {
  req: PayloadRequest;
  collection: SearchCollection;
  documentId: number;
  /** The text to index in the locale, or null when the document must not be found there. */
  textIn: (locale: Locale) => Promise<string | null>;
}

// Locale fallback lets an edit in one locale change the text of the other locales.
export async function indexInEveryLocale({
  req,
  collection,
  documentId,
  textIn,
}: IndexInEveryLocaleParams): Promise<void> {
  for (const { code: locale } of I18N_CONFIG.locales) {
    try {
      const text = await textIn(locale);
      if (text === null) {
        continue;
      }

      await upsertEmbedding({
        collection,
        documentId: String(documentId),
        embedding: await generateEmbedding(text),
        locale,
        pool: vectorPool(req.payload),
      });
    } catch (error) {
      req.payload.logger.error({ error, locale }, `Failed to index ${collection} embedding`);
    }
  }
}
