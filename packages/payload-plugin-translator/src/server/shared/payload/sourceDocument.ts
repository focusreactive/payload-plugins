import type { CollectionSlug } from "payload";

import type { Acting } from "./acting.js";

export type SourceDocumentQuery = {
  acting: Acting;
  collection: CollectionSlug;
  id: string;
  locale: string;
};

/**
 * The single source read: what "translate from X" resolves to, read with the acting user's own
 * rights, drafts included. Both translation write paths and the staleness recompute must go through
 * here, or the fingerprints they compare drift apart.
 *
 * `null` means the document is not available to this user, and does not say whether it was refused
 * or absent - the two answers are deliberately identical. The rights are asked before the read, not
 * learned from a thrown refusal: Payload rolls back the transaction a failing read joined, and inside
 * an editor's save that transaction is their work.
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
