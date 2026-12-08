import type { RequiredDataFromCollectionSlug } from "payload";
import { cache } from "react";

import { MAX_SITE_READ_DEPTH } from "@/lib/constants/siteReadDepth";
import { cacheTag } from "@/lib/utils/cacheTags";
import { scopedCache } from "@/lib/utils/scopedCache";
import { resolveLocale } from "@/lib/utils/resolveLocale";
import type { Locale } from "@/lib/types";

import { getAllDocuments } from "./getAllDocuments";
import { getSiteReader, type SiteReader } from "./getSiteReader";

export const PAGE_RENDER_DEPTH = MAX_SITE_READ_DEPTH;

export async function getPageBySlugQuery(
  pathSegmentsNorm: string[],
  resolvedLocale: Locale,
  { draft, user }: SiteReader
): Promise<RequiredDataFromCollectionSlug<"page"> | null> {
  const targetUrl = `/${pathSegmentsNorm.join("/")}`;
  const lastSegment = pathSegmentsNorm.at(-1)!;

  const docs = await getAllDocuments("page", {
    depth: PAGE_RENDER_DEPTH,
    draft,
    locale: resolvedLocale,
    user,
    where: {
      slug: { equals: lastSegment },
      ...(!draft && {
        _status: { equals: "published" },
      }),
    },
  });

  return docs.find((p) => p?.breadcrumbs?.at(-1)?.url === targetUrl) ?? null;
}

const getPageBySlugCached = cache(
  async (
    segmentsKey: string,
    locale?: Locale
  ): Promise<RequiredDataFromCollectionSlug<"page"> | null> => {
    const pathSegments = JSON.parse(segmentsKey) as string[];
    const reader = await getSiteReader();
    const resolvedLocale = await resolveLocale(locale);
    const pathSegmentsNorm = pathSegments.length === 0 ? ["home"] : [...pathSegments];
    const pathKey = pathSegmentsNorm.join("/");

    if (reader.draft) {
      return getPageBySlugQuery(pathSegmentsNorm, resolvedLocale, reader);
    }

    const res = cacheTag({
      locale: resolvedLocale,
      path: pathKey,
      type: "page",
    });

    return scopedCache(
      () => getPageBySlugQuery(pathSegmentsNorm, resolvedLocale, reader),
      [pathKey, resolvedLocale],
      {
        tags: [res, cacheTag({ type: "pagePaths" })],
      }
    )();
  }
);

export const getPageBySlug = (
  pathSegments: string[],
  locale?: Locale
): Promise<RequiredDataFromCollectionSlug<"page"> | null> =>
  getPageBySlugCached(JSON.stringify(pathSegments), locale);
