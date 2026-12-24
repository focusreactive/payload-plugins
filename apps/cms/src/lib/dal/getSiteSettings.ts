import { resolveLocale } from "@/lib/utils/resolveLocale";
import type { Locale } from "@/lib/types";
import type { SiteSetting } from "@/payload-types";

import { getCachedGlobal } from "./getGlobals";
import { getSiteReader } from "./getSiteReader";

export const getSiteSettings = async ({ locale }: { locale?: Locale }): Promise<SiteSetting> => {
  const reader = await getSiteReader();
  const resolvedLocale = await resolveLocale(locale);

  return await getCachedGlobal("site-settings", 2, resolvedLocale, reader)();
};
