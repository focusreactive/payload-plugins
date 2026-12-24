import { cache } from "react";

import type { Locale } from "@/lib/types";
import type { Page } from "@/payload-types";
import { getSite } from "@/dal/payload-client";

export type AbOriginalPage = Pick<Page, "breadcrumbs" | "meta" | "slug">;

const readOriginal = cache(async (id: number, locale: Locale): Promise<AbOriginalPage | null> => {
  const site = await getSite();
  return site.findByIDOrNull({
    collection: "page",
    depth: 0,
    id,
    locale,
    select: { breadcrumbs: true, meta: { robots: true }, slug: true },
  });
});

export const getAbOriginalPage = (
  page: Pick<Page, "_abVariantOf">,
  locale: Locale
): Promise<AbOriginalPage | null> => {
  const ref = page._abVariantOf;
  if (!ref) {
    return Promise.resolve(null);
  }
  return readOriginal(typeof ref === "object" ? ref.id : ref, locale);
};
