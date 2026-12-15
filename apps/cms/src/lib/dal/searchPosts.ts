import { cache } from "react";

import { BLOG_CONFIG } from "@/lib/config/blog";
import { cacheTag } from "@/lib/utils/cacheTags";
import { scopedCache } from "@/lib/utils/scopedCache";
import { resolveLocale } from "@/lib/utils/resolveLocale";
import type { Locale } from "@/lib/types";
import { orderDocsByIds } from "@/lib/utils/orderDocsByIds";
import { generateEmbedding } from "@/lib/search/generateEmbedding";
import { capSearchQuery, isSearchRateLimited } from "@/lib/search/searchLimits";
import { vectorPool } from "@/lib/search/vectorPool";

import type { getPosts } from "./getPosts";
import { getPayloadClient, getSite } from "./payload-client";
import { runPostSemanticSearch } from "./runPostSemanticSearch";

type PostsResult = Awaited<ReturnType<typeof getPosts>>;

export interface SearchPostsOptions {
  query: string;
  page?: number;
  limit?: number;
  locale?: Locale;
  category?: string;
}

function emptyResult(page: number, limit: number): PostsResult {
  return {
    docs: [],
    hasNextPage: false,
    hasPrevPage: false,
    limit,
    nextPage: null,
    page,
    pagingCounter: 0,
    prevPage: null,
    totalDocs: 0,
    totalPages: 0,
  };
}

async function searchPostsQuery({
  query,
  page,
  limit,
  locale,
  category,
}: {
  query: string;
  page: number;
  limit: number;
  locale: Locale;
  category: string | undefined;
}): Promise<PostsResult> {
  const payload = await getPayloadClient();
  const embedding = await generateEmbedding(query);
  const { ids, total } = await runPostSemanticSearch({
    category,
    embedding,
    limit,
    locale,
    offset: (page - 1) * limit,
    pool: vectorPool(payload),
  });

  if (ids.length === 0) {
    return emptyResult(page, limit);
  }

  const { docs } = await (
    await getSite()
  ).find({
    collection: BLOG_CONFIG.collection,
    depth: 2,
    limit: ids.length,
    locale,
    pagination: false,
    select: {
      authors: true,
      categories: true,
      excerpt: true,
      heroImage: true,
      meta: true,
      publishedAt: true,
      readingTime: true,
      slug: true,
      title: true,
      updatedAt: true,
    },
    where: { id: { in: ids } },
  });

  const ordered = orderDocsByIds(docs, ids);
  const totalPages = Math.ceil(total / limit);

  return {
    docs: ordered,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
    limit,
    nextPage: page < totalPages ? page + 1 : null,
    page,
    pagingCounter: (page - 1) * limit + 1,
    prevPage: page > 1 ? page - 1 : null,
    totalDocs: total,
    totalPages,
  };
}

const searchPostsCached = cache(
  async (
    query: string,
    page: number,
    limit: number,
    locale: Locale,
    category: string | undefined
  ) =>
    scopedCache(
      () => searchPostsQuery({ category, limit, locale, page, query }),
      ["searchPosts", query, page.toString(), limit.toString(), locale, category ?? ""],
      {
        tags: [cacheTag({ locale, type: "postsList" })],
      }
    )()
);

export const searchPosts = async ({
  query: rawQuery,
  page = 1,
  limit = BLOG_CONFIG.postsPerPage,
  locale,
  category,
}: SearchPostsOptions): Promise<PostsResult> => {
  const resolvedLocale = await resolveLocale(locale);
  const query = capSearchQuery(rawQuery);
  if (!query || (await isSearchRateLimited())) {
    return emptyResult(page, limit);
  }

  try {
    return await searchPostsCached(query, page, limit, resolvedLocale, category);
  } catch (error) {
    console.error("[searchPosts] error:", error);
    return emptyResult(page, limit);
  }
};
