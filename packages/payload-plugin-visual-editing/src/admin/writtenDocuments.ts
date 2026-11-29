import type { DocumentEvent } from "payload";

import type { VeLiveDocument } from "../shared/protocol.js";

import { jsonOf } from "../shared/endpointAnswer.js";
import { isPlainObject } from "../shared/plainObject.js";
import { VE_DOCUMENT_WRITTEN_TYPE } from "../shared/protocol.js";
import { isVeDocument, veDocumentOf } from "../shared/veDocument.js";

type Fetch = typeof fetch;

const AS_THE_DRAFT = "depth=0&draft=true";

export function writtenDocumentOf(message: unknown): VeLiveDocument | null {
  if (!isPlainObject(message) || message.type !== VE_DOCUMENT_WRITTEN_TYPE) return null;
  if (!isVeDocument(message)) return null;
  if (message.kind === "collection" && message.docId === undefined) return null;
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

export async function documentEventOf(
  apiUrl: string,
  written: VeLiveDocument,
  fetchOf: Fetch = fetch
): Promise<DocumentEvent | null> {
  try {
    const response = await fetchOf(urlOf(apiUrl, written), { credentials: "include" });
    const doc = response.ok ? await jsonOf(response) : null;
    if (!isPlainObject(doc)) return null;
    const updatedAt = typeof doc.updatedAt === "string" ? doc.updatedAt : new Date().toISOString();
    return {
      doc: doc as DocumentEvent["doc"],
      entitySlug: written.collectionSlug,
      ...(written.kind === "collection" && { id: written.docId }),
      operation: "update",
      updatedAt,
    };
  } catch {
    return null;
  }
}

export async function reportWrittenDocument(
  apiUrl: string,
  written: VeLiveDocument,
  report: (event: DocumentEvent) => void,
  fetchOf: Fetch = fetch
): Promise<void> {
  const event = await documentEventOf(apiUrl, written, fetchOf);
  if (event) report(event);
}
