import type { Payload } from "payload";

import { scopedCache } from "@/lib/utils/scopedCache";

export const DEFAULT_MEDIA_CACHE_TAG = "default-media";
const REVALIDATE_SEC = 60;

async function fetchDefaultMediaId(payload: Payload): Promise<string | number | null> {
  const { docs } = await payload.find({
    collection: "media",
    depth: 0,
    limit: 1,
    overrideAccess: false,
    // `keepSingleDefaultImage` keeps one ticked; should older data hold several, the newest wins.
    sort: "-updatedAt",
    where: {
      isDefaultImage: { equals: true },
    },
  });
  return docs[0]?.id ?? null;
}

/** The media item editors ticked as "Use as the default image", used as a field default. */
export async function getDefaultMediaId(payload: Payload): Promise<string | number | null> {
  return scopedCache(() => fetchDefaultMediaId(payload), ["default-media"], {
    revalidate: REVALIDATE_SEC,
    tags: [DEFAULT_MEDIA_CACHE_TAG],
  })();
}
