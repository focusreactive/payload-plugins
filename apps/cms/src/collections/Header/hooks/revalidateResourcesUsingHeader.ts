import { system } from "@focus-reactive/payload-plugin-guard";
import type { CollectionAfterChangeHook } from "payload";

import { routing } from "@/lib/i18n/routing";
import type { Locale } from "@/lib/types";
import { revalidatePageCache } from "@/lib/utils/revalidatePageCache";
import { revalidateGlobalTags } from "@/dal/globalCacheTags";
import type { Header } from "@/payload-types";

const relationId = (rel: number | Header | null | undefined) =>
  typeof rel === "object" ? rel?.id : rel;

export const revalidateResourcesUsingHeader: CollectionAfterChangeHook<Header> = async ({
  doc,
  req,
}) => {
  const { payload, context } = req;

  if (!context.disableRevalidate) {
    const locales = routing.locales as Locale[];

    const reader = system(
      req,
      "find every page and setting that shows this header, so each cached copy is revalidated",
      ["site-settings", "page"]
    );
    const siteSettings = await reader.findGlobal({ depth: 1, slug: "site-settings" });

    if (
      relationId(siteSettings?.blog?.header) === doc.id ||
      relationId(siteSettings?.notFound?.header) === doc.id
    ) {
      for (const locale of locales) {
        revalidateGlobalTags({ collection: "site-settings", locale });
      }
      payload.logger?.info?.("Revalidated site-settings for every locale");
    }

    const pages = await reader.find({
      collection: "page",
      pagination: false,
      select: {
        breadcrumbs: true,
        id: true,
      },
      where: {
        header: {
          equals: doc.id,
        },
      },
    });

    for (const page of pages.docs) {
      revalidatePageCache({ doc: page, locales, payload });
    }
  }

  return doc;
};
