import { cache } from "react";

import { BLOG_CONFIG } from "@/lib/config/blog";
import { cacheTag } from "@/lib/utils/cacheTags";
import { scopedCache } from "@/lib/utils/scopedCache";
import { resolveLocale } from "@/lib/utils/resolveLocale";
import type { Locale } from "@/lib/types";
import { getPayloadClient } from "@/dal/payload-client";
import type { Post } from "@/payload-types";

import { getSiteReader, type SiteReader } from "./getSiteReader";

async function getPostBySlugQuery(
  slug: string,
  resolvedLocale: Locale,
  { draft, user }: SiteReader
): Promise<Post | null> {
  const payload = await getPayloadClient();

  const result = await payload.find({
    collection: BLOG_CONFIG.collection,
    context: { visualEditing: draft },
    draft,
    limit: 1,
    locale: resolvedLocale,
    overrideAccess: false,
    pagination: false,
    user,
    where: {
      slug: { equals: slug },
      ...(!draft && { _status: { equals: "published" } }),
    },
  });

  return (result.docs?.[0] as Post) || null;
}

const getPostBySlugCached = cache(async (slug: string, locale?: Locale): Promise<Post | null> => {
  const reader = await getSiteReader();
  const resolvedLocale = await resolveLocale(locale);

  if (reader.draft) {
    return getPostBySlugQuery(slug, resolvedLocale, reader);
  }

  return scopedCache(
    () => getPostBySlugQuery(slug, resolvedLocale, reader),
    [slug, resolvedLocale],
    {
      tags: [
        cacheTag({ locale: resolvedLocale, slug, type: "post" }),
        cacheTag({ locale: resolvedLocale, type: "postsList" }),
        cacheTag({ type: "pagePaths" }),
      ],
    }
  )();
});

export const getPostBySlug = ({ slug, locale }: { slug: string; locale?: Locale }) =>
  getPostBySlugCached(slug, locale);
