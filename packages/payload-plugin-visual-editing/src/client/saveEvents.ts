import type { PlainObject } from "../shared/plainObject";
import { type VeLiveDocument, VE_DOCUMENT_SAVED_TYPE } from "../shared/protocol";

import { isVeDocument, veDocumentOf } from "../shared/veDocument";
import { hearTheAdmin } from "./adminWindow";

export type SavedDocument = VeLiveDocument | null;

export const savedDocumentOf = (message: PlainObject): SavedDocument => {
  if (!isVeDocument(message)) return null;
  const { locale } = message;
  return { ...veDocumentOf(message), ...(typeof locale === "string" && { locale }) };
};

export function listenToSaves(
  adminOrigin: () => string,
  onSaved: (saved: SavedDocument) => void,
  win: Window = window
): () => void {
  return hearTheAdmin(win, adminOrigin, (message) => {
    if (message.type === VE_DOCUMENT_SAVED_TYPE) onSaved(savedDocumentOf(message));
  });
}
