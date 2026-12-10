import type { PayloadRequest } from "payload";

import {
  documentKeyText,
  type DocumentAddress,
} from "../../../core/domain/document-address/index.js";

import { mayInitiate } from "./permission.js";
import { refusedTargets } from "./refusedTargets.js";

type OnADocument = { document: DocumentAddress };

type ByCollection = Map<string, Set<string>>;

function collectionDocumentsOf(items: readonly OnADocument[]): ByCollection {
  const grouped: ByCollection = new Map();
  for (const { document } of items) {
    if (document.kind !== "collection") continue;
    const ids = grouped.get(document.collection) ?? new Set<string>();
    ids.add(document.id);
    grouped.set(document.collection, ids);
  }
  return grouped;
}

function globalsOf(items: readonly OnADocument[]): Map<string, DocumentAddress> {
  const globals = new Map<string, DocumentAddress>();
  for (const { document } of items) {
    if (document.kind === "global") globals.set(document.global, document);
  }
  return globals;
}

export async function refusedDocuments(
  payload: PayloadRequest["payload"],
  user: PayloadRequest["user"],
  items: readonly OnADocument[]
): Promise<(item: OnADocument) => boolean> {
  const refused = new Set<string>();

  for (const [collection, ids] of collectionDocumentsOf(items)) {
    const refusedIds = await refusedTargets({ payload, collection, ids: [...ids], user });
    for (const id of refusedIds) {
      refused.add(documentKeyText({ kind: "collection", collection, id }));
    }
  }
  for (const document of globalsOf(items).values()) {
    if (!(await mayInitiate({ payload, document, user }))) refused.add(documentKeyText(document));
  }

  return (item) => refused.has(documentKeyText(item.document));
}
