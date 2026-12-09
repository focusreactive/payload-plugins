import type { DocumentEvent } from "payload";

import type { PlainObject } from "../shared/plainObject.js";
import type { VeLiveDocument } from "../shared/protocol.js";

import { jsonOf } from "../shared/endpointAnswer.js";
import { isPlainObject } from "../shared/plainObject.js";
import { VE_DOCUMENT_WRITTEN_TYPE } from "../shared/protocol.js";
import { isVeDocument, veDocumentOf } from "../shared/veDocument.js";
import { savedAtOf } from "./reportedSaves.js";

type Fetch = typeof fetch;

export type KnownEntities = { collections: readonly string[]; globals: readonly string[] };

const AS_THE_DRAFT = "depth=0&draft=true";

const PATH_SEGMENTS_OF_THEIR_OWN: ReadonlySet<string> = new Set(["", ".", ".."]);

const isKnownDocument = (
  { collectionSlug, docId, kind }: { collectionSlug: string; docId?: string; kind: string },
  { collections, globals }: KnownEntities
): boolean => {
  if (kind === "global") return docId === undefined && globals.includes(collectionSlug);
  return (
    collections.includes(collectionSlug) &&
    docId !== undefined &&
    !PATH_SEGMENTS_OF_THEIR_OWN.has(docId)
  );
};

export function writtenDocumentOf(message: unknown, known: KnownEntities): VeLiveDocument | null {
  if (!isPlainObject(message) || message.type !== VE_DOCUMENT_WRITTEN_TYPE) return null;
  if (!isVeDocument(message) || !isKnownDocument(message, known)) return null;
  const locale = typeof message.locale === "string" ? { locale: message.locale } : {};
  return { ...veDocumentOf(message), ...locale };
}

const urlOf = (apiUrl: string, { collectionSlug, docId, kind, locale }: VeLiveDocument) => {
  const slug = encodeURIComponent(collectionSlug);
  const path =
    kind === "global" ? `globals/${slug}` : `${slug}/${encodeURIComponent(String(docId))}`;
  const inLocale = locale ? `&locale=${encodeURIComponent(locale)}` : "";
  return `${apiUrl}/${path}?${AS_THE_DRAFT}${inLocale}`;
};

export const storedDocumentOf = async (
  apiUrl: string,
  written: VeLiveDocument,
  fetchOf: Fetch
): Promise<PlainObject | null> => {
  try {
    const response = await fetchOf(urlOf(apiUrl, written), { credentials: "include" });
    const doc = response.ok ? await jsonOf(response) : null;
    return isPlainObject(doc) ? doc : null;
  } catch {
    return null;
  }
};

export async function documentEventOf(
  apiUrl: string,
  written: VeLiveDocument,
  fetchOf: Fetch = fetch
): Promise<DocumentEvent> {
  const doc = await storedDocumentOf(apiUrl, written, fetchOf);
  const updatedAt = savedAtOf(doc) ?? new Date().toISOString();
  return {
    ...(doc && { doc: doc as DocumentEvent["doc"] }),
    entitySlug: written.collectionSlug,
    ...(written.kind === "collection" && { id: written.docId }),
    operation: "update",
    updatedAt,
  };
}

export async function reportWrittenDocument(
  apiUrl: string,
  written: VeLiveDocument,
  report: (event: DocumentEvent) => void,
  fetchOf: Fetch = fetch
): Promise<void> {
  report(await documentEventOf(apiUrl, written, fetchOf));
}
