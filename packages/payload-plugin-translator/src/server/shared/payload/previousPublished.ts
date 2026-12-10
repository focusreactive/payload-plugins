import type { CollectionSlug, GlobalSlug, Where } from "payload";

import type { PreviousPublishedAsk } from "./PreviousPublished.types.js";
import { freshReq } from "./RequestScope.shapes.js";

const PUBLISHED = { "version._status": { equals: "published" } } as const;

const publishedRowsOf = (id: string): Where => {
  return { and: [{ parent: { equals: id } }, PUBLISHED] };
};

/**
 * The source text as the publish before this one left it, or `null` after a first publish or a
 * history pruned past it. `scope` must carry the running save's transaction: that save's own row
 * is written but not committed, and it is the row this read skips (`limit: 2`).
 */
export async function previousPublished(
  ask: PreviousPublishedAsk
): Promise<Record<string, unknown> | null> {
  const { payload, document, locale, scope } = ask;
  const shared = {
    req: freshReq(scope),
    sort: "-updatedAt",
    limit: 2,
    locale,
    depth: 0,
    pagination: false,
    overrideAccess: true,
  } as const;

  switch (document.kind) {
    case "collection": {
      // security-allow local-api: the version row is shown to nobody — two fingerprints are compared inside the plugin, and the caller's right to the document was settled by the save that is running
      const history = await payload.findVersions({
        ...shared,
        collection: document.collection as CollectionSlug,
        where: publishedRowsOf(document.id),
      });
      return history.docs[1]?.version ?? null;
    }
    case "global": {
      // security-allow local-api: the version row is shown to nobody — two fingerprints are compared inside the plugin, and the caller's right to the document was settled by the save that is running
      const history = await payload.findGlobalVersions({
        ...shared,
        slug: document.global as GlobalSlug,
        where: PUBLISHED,
      });
      return history.docs[1]?.version ?? null;
    }
    default:
      return document satisfies never;
  }
}
