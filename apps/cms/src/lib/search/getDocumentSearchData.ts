import { getSite } from "@/dal";
import type { Locale } from "@/lib/types";
import { buildUrl } from "@/lib/utils/path/buildUrl";

import type { SearchCollection } from "./types";

interface DisplayData {
  title: string;
  slug: string;
  url: string;
  imageUrl: string | null;
  imageAlt: string | null;
}

export async function getDocumentSearchData(
  documentId: string,
  collection: SearchCollection,
  locale: string
): Promise<DisplayData | null> {
  const site = await getSite();

  if (collection === "page") {
    const doc = await site.findByIDOrNull({
      collection: "page",
      depth: 1,
      id: documentId,
      locale: locale as Locale,
    });
    if (!doc || doc._abVariantOf) {
      return null;
    }

    const [hero] = doc.hero ?? [];
    let imageUrl: string | null = null;
    let imageAlt: string | null = null;

    if (hero && hero.blockType === "hero") {
      const image = hero.image?.image;

      if (image && typeof image !== "number") {
        imageUrl = image.url ?? null;
        imageAlt = image.alt;
      }
    }

    return {
      imageAlt,
      imageUrl,
      slug: doc.slug,
      title: doc.title,
      url:
        buildUrl({
          absolute: false,
          breadcrumbs: doc.breadcrumbs,
          collection: "page",
          locale,
          slug: doc.slug,
        }) || "/",
    };
  }

  if (collection === "post") {
    const doc = await site.findByIDOrNull({
      collection: "posts",
      depth: 1,
      id: documentId,
      locale: locale as Locale,
    });
    if (!doc) {
      return null;
    }

    const { heroImage } = doc;
    let imageUrl: string | null = null;
    let imageAlt: string | null = null;

    if (heroImage && typeof heroImage !== "number") {
      imageUrl = heroImage.url ?? null;
      imageAlt = heroImage.alt;
    }

    return {
      imageAlt,
      imageUrl,
      slug: doc.slug,
      title: doc.title,
      url: buildUrl({
        absolute: false,
        collection: "posts",
        locale,
        slug: doc.slug,
      }),
    };
  }

  return null;
}
