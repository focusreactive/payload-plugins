import { BLOG_CONFIG } from "@/lib/config/blog";
import type { Locale } from "@/lib/types";
import { getPayloadClient } from "@/dal/payload-client";
import type { Post } from "@/payload-types";

import { getSiteReader } from "./getSiteReader";

const RELATED_POSTS_COUNT = 3;

/**
 * Returns up to 3 related posts for a given post.
 * Prioritizes manually selected related posts, then backfills
 * from the same categories sorted by publish date (newest first).
 * Excludes the current post from results.
 * If not enough posts match the filters, returns only those available.
 */
export async function getRelatedPosts({
  post,
  locale,
}: {
  post: Post;
  locale: Locale;
}): Promise<Post[]> {
  const { draft, user } = await getSiteReader();

  const manualPosts = (post.relatedPosts ?? []).filter(
    (p): p is Post => typeof p === "object" && p !== null
  );

  if (manualPosts.length >= RELATED_POSTS_COUNT) {
    return manualPosts.slice(0, RELATED_POSTS_COUNT);
  }

  const remaining = RELATED_POSTS_COUNT - manualPosts.length;
  const excludeIds = [post.id, ...manualPosts.map((p) => p.id)];

  const categoryIds = (post.categories ?? [])
    .map((cat) => (typeof cat === "object" ? cat.id : cat))
    .filter(Boolean);

  if (categoryIds.length === 0) {
    return manualPosts;
  }

  const payload = await getPayloadClient();

  const { docs: backfillPosts } = await payload.find({
    collection: BLOG_CONFIG.collection,
    context: { visualEditing: draft },
    depth: 1,
    draft,
    limit: remaining,
    locale,
    overrideAccess: false,
    select: {
      categories: true,
      heroImage: true,
      publishedAt: true,
      readingTime: true,
      slug: true,
      title: true,
    },
    sort: "-publishedAt",
    user,
    where: {
      and: [
        { id: { not_in: excludeIds } },
        { categories: { in: categoryIds } },
        ...(!draft ? [{ _status: { equals: "published" } }] : []),
      ],
    },
  });

  return [...manualPosts, ...(backfillPosts as Post[])];
}
