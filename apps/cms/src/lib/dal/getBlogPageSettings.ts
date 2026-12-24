import { resolveLocale } from "@/lib/utils/resolveLocale";
import type { Locale } from "@/lib/types";
import type { SiteSetting } from "@/payload-types";

import { getCachedGlobal } from "./getGlobals";
import { getSiteReader } from "./getSiteReader";

export type BlogPageSettingsData = NonNullable<SiteSetting["blog"]>;

export const getBlogPageSettings = async ({
  locale,
}: {
  locale?: Locale;
}): Promise<BlogPageSettingsData> => {
  const reader = await getSiteReader();
  const resolvedLocale = await resolveLocale(locale);

  const settings = (await getCachedGlobal(
    "site-settings",
    1,
    resolvedLocale,
    reader
  )()) as SiteSetting;

  return settings.blog;
};
