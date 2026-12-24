import { hasLocale } from "next-intl";

import { getPayloadClient } from "@/dal";
import { routing } from "@/lib/i18n/routing";
import type { Locale } from "@/lib/types";

import { generateQueryEmbedding } from "./generateEmbedding";
import { getDocumentSearchData } from "./getDocumentSearchData";
import { runSearch } from "./runSearch";
import { capSearchQuery, isSearchRateLimited } from "./searchLimits";
import { vectorPool } from "./vectorPool";
import type { SearchResultItem } from "./types";

type Response =
  | {
      success: true;
      data: SearchResultItem[];
    }
  | {
      success: false;
      error: string;
    };

interface Params {
  query: string;
  locale: Locale;
}

const MAX_RESULTS = 12;

export async function search({ query: rawQuery, locale }: Params): Promise<Response> {
  const query = capSearchQuery(rawQuery);
  if (!(query && hasLocale(routing.locales, locale))) {
    return { data: [], success: true };
  }
  if (await isSearchRateLimited()) {
    return { error: "Too many searches", success: false };
  }

  try {
    const [embedding, payload] = await Promise.all([
      generateQueryEmbedding(query),
      getPayloadClient(),
    ]);

    const { hits } = await runSearch({
      collections: ["page", "post"],
      embedding,
      limit: MAX_RESULTS,
      locale,
      pool: vectorPool(payload),
      query,
    });

    const items = await Promise.all(
      hits.map(async (hit) => {
        const displayData = await getDocumentSearchData(hit.documentId, hit.collection, locale);
        return displayData && { ...hit, ...displayData };
      })
    );

    return {
      data: items.filter((item) => item !== null),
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
