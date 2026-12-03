import { getPayloadClient } from "@/dal/payload-client";
import type { Locale } from "@/lib/types";
import type { StandalonePreviewCollection } from "@/lib/utils/standalonePreview";
import { resolveLocale } from "@/lib/utils/resolveLocale";
import type { Config } from "@/payload-types";

import { PAGE_RENDER_DEPTH } from "./getPageBySlug";
import { getSiteReader } from "./getSiteReader";

const PREVIEW_DEPTH: Record<StandalonePreviewCollection, number> = {
  footer: 1,
  globalBlock: PAGE_RENDER_DEPTH,
  header: 1,
};

export async function getPreviewDocument<TCollection extends StandalonePreviewCollection>({
  collection,
  id,
  locale,
}: {
  collection: TCollection;
  id: number;
  locale?: Locale;
}): Promise<Config["collections"][TCollection] | null> {
  const { draft, user } = await getSiteReader();
  if (!draft) return null;

  const payload = await getPayloadClient();

  const doc = await payload.findByID({
    collection,
    context: { visualEditing: true },
    depth: PREVIEW_DEPTH[collection],
    disableErrors: true,
    draft: true,
    id,
    locale: await resolveLocale(locale),
    overrideAccess: false,
    user,
  });

  return doc as Config["collections"][TCollection] | null;
}
