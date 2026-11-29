import type { VeDocument, VeDocumentInfo } from "../../shared/protocol.js";

import { collectionDocumentOf, documentAddressOf } from "../../shared/veDocument.js";

export type DocumentBadge = "others" | "all" | "none";

export type DocumentLabel = (info: VeDocumentInfo) => string | null;

export type PageDocument = { collection: string; id: string | number } | { global: string };

export type OwnerOptions = {
  documentBadge?: DocumentBadge;
  documentLabel?: DocumentLabel;
  document?: PageDocument;
};

export type OwnersDeps = {
  getOptions(): OwnerOptions;
  infoOf(document: VeDocument): VeDocumentInfo | undefined;
  documentOfTheForm(): VeDocument | null;
};

const TITLE_SEPARATOR = " · ";

export const defaultDocumentLabel: DocumentLabel = ({ label, title }) =>
  title ? `${label}${TITLE_SEPARATOR}${title}` : label;

export const veDocumentOfPage = (document: PageDocument): VeDocument =>
  "global" in document
    ? { collectionSlug: document.global, kind: "global" }
    : collectionDocumentOf(document.collection, document.id);

export function createOwnerOf({ documentOfTheForm, getOptions, infoOf }: OwnersDeps) {
  const primaryDocument = (): VeDocument | null => {
    const ofTheForm = documentOfTheForm();
    if (ofTheForm) return ofTheForm;
    const { document } = getOptions();
    return document ? veDocumentOfPage(document) : null;
  };

  const isPrimary = (document: VeDocument): boolean => {
    const primary = primaryDocument();
    return primary !== null && documentAddressOf(primary) === documentAddressOf(document);
  };

  return (document: VeDocument): string | null => {
    const { documentBadge = "others", documentLabel = defaultDocumentLabel } = getOptions();
    if (documentBadge === "none") return null;
    if (documentBadge === "others" && isPrimary(document)) return null;
    const info = infoOf(document);
    return info ? documentLabel(info) : null;
  };
}
