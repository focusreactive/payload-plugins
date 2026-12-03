import { getPayloadClient } from "@/dal";

import { generateEmbedding } from "./generateEmbedding";
import { getDocumentSearchData } from "./getDocumentSearchData";
import { groupResultsByCollection } from "./groupResultsByCollection";
import { runSemanticSearch } from "./runSemanticSearch";
import { capSearchQuery, isSearchRateLimited } from "./searchLimits";
import { vectorPool } from "./vectorPool";
import type { SearchResultGroup } from "./types";

type Response =
  | {
      success: true;
      data: SearchResultGroup[];
    }
  | {
      success: false;
      error: string;
    };

interface Params {
  query: string;
  locale: string;
}

const VALID_LOCALES = new Set(["en", "es"]);

export async function search({ query: rawQuery, locale }: Params): Promise<Response> {
  const query = capSearchQuery(rawQuery);
  if (!(query && VALID_LOCALES.has(locale))) {
    return {
      data: [],
      success: true,
    };
  }
  if (await isSearchRateLimited()) {
    return { error: "Too many searches", success: false };
  }

  try {
    const [embedding, payload] = await Promise.all([generateEmbedding(query), getPayloadClient()]);

    const rawItems = await runSemanticSearch({ embedding, locale, pool: vectorPool(payload) });

    const enrichedItems = await Promise.all(
      rawItems.map(async (item) => {
        const displayData = await getDocumentSearchData(
          payload,
          item.documentId,
          item.collection,
          item.locale
        );

        if (!displayData) {
          return null;
        }

        return { ...item, ...displayData };
      })
    );

    const items = enrichedItems.filter((item) => item !== null);
    const groups = groupResultsByCollection(items);

    return {
      data: groups,
      success: true,
    };
  } catch (error) {
    console.error("[search] error:", error);

    return {
      error: "Search failed",
      success: false,
    };
  }
}
