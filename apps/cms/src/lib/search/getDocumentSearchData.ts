import { getSite } from "@/dal";
import type { Locale } from "@/lib/types";
import { buildUrl } from "@/lib/utils/path/buildUrl";
import type { Media } from "@/payload-types";

import type { SearchCollection, SearchResultItem } from "./types";

type DisplayData = Omit<SearchResultItem, "collection" | "documentId">;

const firstImage = (...candidates: (number | Media | null | undefined)[]) => {
  const image = candidates.find((candidate): candidate is Media => typeof candidate === "object");
  return { imageAlt: image?.alt ?? null, imageUrl: image?.url ?? null };
};

export async function getDocumentSearchData(
  documentId: string,
  collection: SearchCollection,
  locale: Locale
): Promise<DisplayData | null> {
  const site = await getSite();

  if (collection === "page") {
    const doc = await site.findByIDOrNull({ collection: "page", depth: 1, id: documentId, locale });
    if (!doc || doc._abVariantOf) {
      return null;
    }

    const [hero] = doc.hero ?? [];

    return {
      ...firstImage(hero?.blockType === "hero" ? hero.image?.image : null, doc.meta?.image),
      summary: doc.meta?.description ?? null,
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

  const doc = await site.findByIDOrNull({ collection: "posts", depth: 1, id: documentId, locale });
  if (!doc) {
    return null;
  }

  return {
    ...firstImage(doc.heroImage, doc.meta?.image),
    summary: doc.excerpt,
    title: doc.title,
    url: buildUrl({ absolute: false, collection: "posts", locale, slug: doc.slug }),
  };
}
