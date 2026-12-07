import { cacheTag } from "@/lib/utils/cacheTags";
import { scopedCache } from "@/lib/utils/scopedCache";
import type { Locale } from "@/lib/types";
import { getSite } from "@/dal/payload-client";

export async function getRedirects(locale: Locale) {
  const { docs: redirects } = await (
    await getSite()
  ).find({
    collection: "redirects",
    depth: 2,
    limit: 0,
    locale,
    pagination: false,
  });

  return redirects;
}

export const getCachedRedirects = ({ locale }: { locale: Locale }) =>
  scopedCache(async () => getRedirects(locale), ["redirects", locale], {
    tags: ["redirects", cacheTag({ locale, type: "redirect" }), cacheTag({ type: "pagePaths" })],
  });
