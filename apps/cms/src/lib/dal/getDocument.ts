import { cacheTag } from "@/lib/utils/cacheTags";
import { scopedCache } from "@/lib/utils/scopedCache";
import { getPayloadClient } from "@/dal/payload-client";
import type { Config } from "@/payload-types";

type Collection = keyof Config["collections"];

async function getDocument(collection: Collection, slug: string, depth = 0) {
  const payload = await getPayloadClient();

  const page = await payload.find({
    collection,
    depth,
    overrideAccess: false,
    where: {
      slug: {
        equals: slug,
      },
    },
  });

  return page.docs[0];
}

async function getDocumentByID(
  collection: Collection,
  id: number,
  depth = 1
): Promise<Config["collections"][Collection] | null> {
  const payload = await getPayloadClient();
  try {
    const doc = await payload.findByID({
      collection,
      depth,
      draft: false,
      id,
      overrideAccess: false,
    });
    return doc as Config["collections"][Collection];
  } catch {
    return null;
  }
}

export const getCachedDocument = (collection: Collection, slug: string) =>
  scopedCache(async () => getDocument(collection, slug), [collection, slug], {
    tags: [`${collection}_${slug}`],
  });

export const getCachedDocumentByID = (collection: Collection, id: number) =>
  scopedCache(async () => getDocumentByID(collection, id), [collection, id.toString()], {
    tags: [`${collection}_id_${id}`, cacheTag({ type: "pagePaths" })],
  });
