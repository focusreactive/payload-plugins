import { TranslatorBug } from "../../errors/index.js";

import type { DocumentAddress } from "./DocumentAddress.types.js";
import type { StoredDocumentKey } from "./StoredDocumentKey.types.js";

const GLOBAL_PREFIX = "global:";
const GLOBAL_ID = "global";

export function storedKeyOf(address: DocumentAddress): StoredDocumentKey {
  if (address.kind === "global") {
    return { slug: `${GLOBAL_PREFIX}${address.global}`, id: GLOBAL_ID, storedDocumentKey: true };
  }
  return { slug: address.collection, id: address.id, storedDocumentKey: true };
}

export function addressOfStoredKey(slug: string, id: string): DocumentAddress {
  if (!slug.startsWith(GLOBAL_PREFIX)) return { kind: "collection", collection: slug, id };
  if (id !== GLOBAL_ID) {
    throw new TranslatorBug(
      `a global's stored row carries the id "${id}" instead of "${GLOBAL_ID}"`
    );
  }
  return { kind: "global", global: slug.slice(GLOBAL_PREFIX.length) };
}

export function isReservedForGlobals(slug: string): boolean {
  return slug.startsWith(GLOBAL_PREFIX);
}
