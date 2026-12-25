import { DEFAULT_VALUES } from "@/lib/constants/defaultValues";
import { resolveLocale } from "@/lib/utils/resolveLocale";
import type { Locale } from "@/lib/types";
import type { SiteSetting } from "@/payload-types";

import { getCachedGlobal } from "./getGlobals";
import { getSiteReader } from "./getSiteReader";

const { blogDescription, blogTitle, readMoreLabel, relatedPostsLabel } =
  DEFAULT_VALUES.collections.siteSettings.blog;

const defaultBlogSettings = (locale: Locale): SiteSetting["blog"] => ({
  description: blogDescription[locale],
  meta: { robots: "index" },
  readMoreLabel: readMoreLabel[locale],
  relatedPostsLabel: relatedPostsLabel[locale],
  title: blogTitle[locale],
});

export const getSiteSettings = async ({ locale }: { locale?: Locale }): Promise<SiteSetting> => {
  const reader = await getSiteReader();
  const resolvedLocale = await resolveLocale(locale);

  const settings = await getCachedGlobal("site-settings", 2, resolvedLocale, reader)();

  return { ...settings, blog: settings.blog ?? defaultBlogSettings(resolvedLocale) };
};
