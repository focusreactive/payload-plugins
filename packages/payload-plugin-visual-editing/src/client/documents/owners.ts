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

export interface Owners {
  ownerOf(document: VeDocument): string | null;
  nameOf(document: VeDocument): string | null;
  isPrimary(document: VeDocument): boolean;
  isOther(document: VeDocument): boolean;
  isPrimaryKnown(): boolean;
}

export function createOwners({ documentOfTheForm, getOptions, infoOf }: OwnersDeps): Owners {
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

  const isOther = (document: VeDocument): boolean =>
    primaryDocument() === null ? document.kind === "global" : !isPrimary(document);

  const nameOf = (document: VeDocument): string | null => {
    const { documentLabel = defaultDocumentLabel } = getOptions();
    const info = infoOf(document);
    return info ? documentLabel(info) : null;
  };

  return {
    isOther,
    isPrimary,
    isPrimaryKnown: () => primaryDocument() !== null,
    nameOf,
    ownerOf(document) {
      const { documentBadge = "others" } = getOptions();
      if (documentBadge === "none") return null;
      if (documentBadge === "others" && isPrimary(document)) return null;
      return nameOf(document);
    },
  };
}
