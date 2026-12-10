import type {
  CollectionAddress,
  DocumentAddress,
  GlobalAddress,
} from "../DocumentAddress.types.js";
import type { StoredDocumentKey } from "../StoredDocumentKey.types.js";
import { storedKeyOf } from "../documentKey.js";

export const aCollectionDocument: CollectionAddress = {
  kind: "collection",
  collection: "posts",
  id: "p1",
};
export const aGlobal: GlobalAddress = { kind: "global", global: "header" };

// @ts-expect-error a global has no id
export const aGlobalWithAnId: DocumentAddress = { kind: "global", global: "header", id: "x" };

// @ts-expect-error a collection document always has an id
export const aCollectionWithoutAnId: DocumentAddress = { kind: "collection", collection: "posts" };

// @ts-expect-error a literal pair is not a stored key: only storedKeyOf mints one
export const aLiteralKey: StoredDocumentKey = { slug: "posts", id: "p1" };

export const aMintedKey: StoredDocumentKey = storedKeyOf(aGlobal);
