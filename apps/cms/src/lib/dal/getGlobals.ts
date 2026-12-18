import { cacheTag } from "@/lib/utils/cacheTags";
import { scopedCache } from "@/lib/utils/scopedCache";
import { resolveLocale } from "@/lib/utils/resolveLocale";
import type { Locale } from "@/lib/types";
import { getSite } from "@/dal/payload-client";

import type { SiteReader } from "./getSiteReader";
import { formatGlobalCacheTag, type GlobalSlug } from "./globalCacheTags";

async function getGlobal(
  slug: GlobalSlug,
  depth: number,
  locale: Locale | undefined,
  { draft, user }: SiteReader
) {
  return await (
    await getSite()
  ).findGlobal({
    context: { visualEditing: draft },
    depth,
    draft,
    locale,
    slug,
    user,
  });
}

export const getCachedGlobal = (
  collection: GlobalSlug,
  depth: number = 2,
  locale: Locale | undefined,
  reader: SiteReader
) => {
  if (reader.draft) {
    return async () => {
      const resolvedLocale = locale ? await resolveLocale(locale) : undefined;
      return getGlobal(collection, depth, resolvedLocale, reader);
    };
  }

  return scopedCache(
    async () => {
      const resolvedLocale = locale ? await resolveLocale(locale) : undefined;
      return getGlobal(collection, depth, resolvedLocale, reader);
    },
    [collection, String(depth), locale || ""],
    {
      tags: [formatGlobalCacheTag(collection, locale), cacheTag({ type: "pagePaths" })],
    }
  );
};
