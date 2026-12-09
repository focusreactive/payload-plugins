import { getPayloadClient, readFromCms, siteReadsOverHttp } from "@/dal";
import { runPostSemanticSearch } from "@/dal/runPostSemanticSearch";
import type { Locale } from "@/lib/types";

import { generateEmbedding } from "./generateEmbedding";
import { runSemanticSearch } from "./runSemanticSearch";
import type { SearchRawItem } from "./types";
import { vectorPool } from "./vectorPool";

export const SITE_SEARCH_PATH = "/api/site-search";

export interface PostRankingQuery {
  category?: string;
  limit: number;
  locale: Locale;
  offset: number;
  query: string;
}

export interface PostRanking {
  ids: number[];
  total: number;
}

const embeddingAndPool = async (query: string) => {
  const [embedding, payload] = await Promise.all([generateEmbedding(query), getPayloadClient()]);
  return { embedding, pool: vectorPool(payload) };
};

export const rankDocumentsInDatabase = async (query: string, locale: string) =>
  await runSemanticSearch({ ...(await embeddingAndPool(query)), locale });

export const rankPostsInDatabase = async ({ query, ...ranking }: PostRankingQuery) =>
  await runPostSemanticSearch({ ...(await embeddingAndPool(query)), ...ranking });

// The vector index lives in the database of the CMS, so a site without one asks the CMS for the ranking.
export const rankDocuments = async (query: string, locale: string): Promise<SearchRawItem[]> =>
  siteReadsOverHttp()
    ? await readFromCms(SITE_SEARCH_PATH, { kind: "documents", locale, q: query })
    : await rankDocumentsInDatabase(query, locale);

export const rankPosts = async (ranking: PostRankingQuery): Promise<PostRanking> =>
  siteReadsOverHttp()
    ? await readFromCms(SITE_SEARCH_PATH, {
        kind: "posts",
        limit: String(ranking.limit),
        locale: ranking.locale,
        offset: String(ranking.offset),
        q: ranking.query,
        ...(ranking.category && { category: ranking.category }),
      })
    : await rankPostsInDatabase(ranking);
