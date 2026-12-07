import { resolveLocale } from "@/lib/utils/resolveLocale";
import type { Locale } from "@/lib/types";
import type { SiteSetting } from "@/payload-types";

import { getCachedGlobal } from "./getGlobals";
import { getSiteReader } from "./getSiteReader";

export const getNotFoundSettings = async ({
  locale,
}: {
  locale?: Locale;
}): Promise<NonNullable<SiteSetting["notFound"]>> => {
  const reader = await getSiteReader();
  const resolvedLocale = await resolveLocale(locale);

  const settings = (await getCachedGlobal(
    "site-settings",
    2,
    resolvedLocale,
    reader
  )()) as SiteSetting;

  return settings.notFound ?? {};
};
