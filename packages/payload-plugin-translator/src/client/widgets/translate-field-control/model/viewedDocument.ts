import type { DocumentAddress } from "../../../entities/translation/index";
import type { TranslateKitConfig } from "../../../../types/wire/TranslateKitConfig";
import type { DocumentInfoSlice } from "./DocumentInfo.shapes";
import type { ViewedDocument } from "./ViewedDocument.types";

const UNSAVED: ViewedDocument = { state: "unsaved" };

export function viewedDocument({
  collectionSlug,
  globalSlug,
  id,
  data,
}: DocumentInfoSlice): ViewedDocument {
  if (collectionSlug !== undefined) {
    if (id === undefined || id === null) return UNSAVED;
    return {
      state: "saved",
      address: { kind: "collection", collection: collectionSlug, id: String(id) },
    };
  }
  if (globalSlug === undefined) return { state: "none" };
  if (data?.id === undefined || data.id === null) return UNSAVED;
  return { state: "saved", address: { kind: "global", global: globalSlug } };
}

export function isListed(
  address: DocumentAddress,
  globals: TranslateKitConfig["globals"]
): boolean {
  return address.kind === "collection" || globals[address.global] !== undefined;
}
