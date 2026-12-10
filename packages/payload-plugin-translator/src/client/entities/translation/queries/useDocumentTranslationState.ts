import { skipToken, useQuery } from "@tanstack/react-query";

import type { DocumentId } from "../../../../types/wire/primitives.js";
import { useTranslationRepository } from "../api/TranslationRepositoryContext.js";
import type { DocumentAddress } from "../model/DocumentAddress.types.js";
import { pollWhileRunning } from "./polling.js";
import { translationKeys } from "./translationKeys.js";

type MaybeSavedDocument =
  | { kind: "collection"; collection: string; id: DocumentId | undefined }
  | { kind: "global"; global: string };

const UNSAVED_DOCUMENT: DocumentId = "";

const keyOf = (document: MaybeSavedDocument) => {
  if (document.kind === "global") return translationKeys.globalDocument(document.global);
  return translationKeys.document(document.collection, document.id ?? UNSAVED_DOCUMENT);
};

const savedAddressOf = (document: MaybeSavedDocument): DocumentAddress | null => {
  if (document.kind === "global") return document;
  if (document.id === undefined) return null;
  return { kind: "collection", collection: document.collection, id: document.id };
};

export function useDocumentTranslationState(document: MaybeSavedDocument) {
  const repository = useTranslationRepository();
  const address = savedAddressOf(document);
  return useQuery({
    queryKey: keyOf(document),
    queryFn: address === null ? skipToken : () => repository.getDocumentState(address),
    refetchInterval: ({ state }) => pollWhileRunning(state.data?.locales ?? []),
    refetchOnWindowFocus: "always",
  });
}
