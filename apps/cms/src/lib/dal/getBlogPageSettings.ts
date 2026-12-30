import type { Locale } from "@/lib/types";
import type { SiteSetting } from "@/payload-types";

import { getSiteSettings } from "./getSiteSettings";

export type BlogPageSettingsData = SiteSetting["blog"];

export const getBlogPageSettings = async ({
  locale,
}: {
  locale?: Locale;
}): Promise<BlogPageSettingsData> => {
  const { blog } = await getSiteSettings({ locale });

  return blog;
};
