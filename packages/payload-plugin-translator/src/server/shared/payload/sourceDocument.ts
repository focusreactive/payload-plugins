import type { CollectionSlug } from "payload";

import type { Acting } from "./acting.js";

export type SourceDocumentQuery = {
  acting: Acting;
  collection: CollectionSlug;
  id: string;
  locale: string;
};

/**
 * Every source read goes through here, or the fingerprints compared for staleness drift apart.
 * Rights are asked before the read: a failing read rolls back the transaction it joined, which can
 * be the editor's save.
 */
export async function fetchSourceDocument(
  query: SourceDocumentQuery
): Promise<Record<string, unknown> | null> {
  const { acting, collection, id, locale } = query;
  const caller = await acting.caller(locale);
  if (!(await caller.can("read", { collection, id }))) return null;

  return (await caller.findByID({
    collection,
    id,
    locale,
    depth: 0,
    draft: true,
    fallbackLocale: false,
  })) as Record<string, unknown>;
}
