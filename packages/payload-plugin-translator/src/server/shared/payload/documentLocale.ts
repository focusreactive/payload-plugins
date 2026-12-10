import type { CollectionSlug, GlobalSlug, Payload } from "payload";

import type { DocumentAddress } from "../../../core/domain/document-address/index.js";

import type { RequestScope } from "./RequestScope.shapes.js";
import { freshReq } from "./RequestScope.shapes.js";
import { enforcedAtTheRead } from "./enforcedAtTheRead.js";
import { latestOf } from "./worldOfCollection.js";

type DocumentLocaleQuery = {
  payload: Payload;
  document: DocumentAddress;
  locale: string;
  user?: Record<string, unknown> | null;
  scope?: RequestScope;
};

/**
 * The document's latest version in one locale, with no fallback to another. `null` means the
 * document is not available to this caller, and does not say whether it was refused or absent.
 *
 * A global that was never saved reads as `{}` under a read rule that answers `true`, and as `null`
 * under one that answers a query (`globals/operations/findOne.js`).
 */
export function fetchDocumentLocale(query: DocumentLocaleQuery) {
  const { payload, document, locale, user, scope } = query;
  const read = {
    req: freshReq(scope ?? {}),
    locale,
    depth: 0,
    ...enforcedAtTheRead(user),
    ...latestOf(payload, document),
  } as const;

  switch (document.kind) {
    case "collection":
      // security-allow local-api: enforcedAtTheRead puts the caller on the read, so the host's own read rule decides what comes back
      return payload.findByID({
        ...read,
        collection: document.collection as CollectionSlug,
        id: document.id,
      });
    case "global":
      // security-allow local-api: enforcedAtTheRead puts the caller on the read, so the host's own read rule decides what comes back
      return payload.findGlobal({ ...read, slug: document.global as GlobalSlug });
    default:
      return document satisfies never;
  }
}
