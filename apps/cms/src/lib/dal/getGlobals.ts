import { cacheTag } from "@/lib/utils/cacheTags";
import { revalidateScopedTag, scopedCache } from "@/lib/utils/scopedCache";
import { resolveLocale } from "@/lib/utils/resolveLocale";
import type { Locale } from "@/lib/types";
import { getPayloadClient } from "@/dal/payload-client";

import type { SiteReader } from "./getSiteReader";

type GlobalSlug = "site-settings";

export function formatGlobalCacheTag(collection: GlobalSlug, locale?: Locale): string {
  return `${collection}${locale ? `_${locale}` : ""}`;
}

export function revalidateGlobalTags(params: { collection: GlobalSlug; locale: Locale }): void {
  const { collection, locale } = params;
  revalidateScopedTag(formatGlobalCacheTag(collection), "max");
  revalidateScopedTag(formatGlobalCacheTag(collection, locale), "max");
}

async function getGlobal(
  slug: GlobalSlug,
  depth: number,
  locale: Locale | undefined,
  { draft, user }: SiteReader
) {
  const payload = await getPayloadClient();
  return await payload.findGlobal({
    context: { visualEditing: draft },
    depth,
    draft,
    locale,
    overrideAccess: false,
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
