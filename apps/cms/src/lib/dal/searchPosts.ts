import { cache } from "react";

import { BLOG_CONFIG } from "@/lib/config/blog";
import { cacheTag } from "@/lib/utils/cacheTags";
import { scopedCache } from "@/lib/utils/scopedCache";
import { resolveLocale } from "@/lib/utils/resolveLocale";
import type { Locale } from "@/lib/types";
import { orderDocsByIds } from "@/lib/utils/orderDocsByIds";
import { capSearchQuery, isSearchRateLimited } from "@/lib/search/searchLimits";
import { rankPosts } from "@/lib/search/semanticRanking";

import type { getPosts } from "./getPosts";
import { getSite } from "./payload-client";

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

async function searchPostsQuery(
  query: string,
  page: number,
  limit: number,
  locale: Locale,
  category: string | undefined
): Promise<PostsResult> {
  const { ids, total } = await rankPosts({
    category,
    limit,
    locale,
    offset: (page - 1) * limit,
    query,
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
      () => searchPostsQuery(query, page, limit, locale, category),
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
