import type { GlobalAfterChangeHook } from "payload";

import { routing } from "@/lib/i18n/routing";
import type { Locale } from "@/lib/types";
import { revalidateGlobalTags } from "@/dal/globalCacheTags";

export const revalidateSiteSettings: GlobalAfterChangeHook = async ({ doc, req }) => {
  const { payload, context } = req;

  if (!context.disableRevalidate) {
    for (const locale of routing.locales as Locale[]) {
      revalidateGlobalTags({ collection: "site-settings", locale });
    }
    payload.logger?.info?.("Revalidated site-settings for every locale");
  }

  return doc;
};
