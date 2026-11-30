import type { VeEditedField, VeLiveDocument } from "../../shared/protocol.js";
import type { OpenForm } from "./formEdit.js";

import { uploadOf } from "../../shared/fieldWrite.js";
import { isPlainObject } from "../../shared/plainObject.js";
import { VE_PICK_MEDIA_TYPE } from "../../shared/protocol.js";
import { idOf } from "../../shared/veDocument.js";
import { fieldOfDocument, fieldsOfForm } from "./formEdit.js";

export type MediaPick = { collection: string; field: VeEditedField; path: string };

type FetchMedia = (url: string, init: RequestInit) => Promise<Response>;

const WITHOUT_RELATED_DOCUMENTS = "depth=0";

export const pickOfDocument = (data: unknown, document: VeLiveDocument): VeEditedField | null =>
  fieldOfDocument(data, VE_PICK_MEDIA_TYPE, document);

export const chosenMediaOf = (data: unknown): number | string | null =>
  isPlainObject(data) ? idOf(data.mediaId) : null;

export function mediaPickOf(field: VeEditedField, openForm: OpenForm): MediaPick | null {
  const upload = uploadOf(fieldsOfForm(openForm), field);
  return upload && { collection: upload.collection, field, path: upload.field.formPath };
}

export async function fetchPickedMedia(
  apiUrl: string,
  collection: string,
  id: number | string,
  fetchMedia: FetchMedia = fetch
): Promise<unknown> {
  try {
    const response = await fetchMedia(
      `${apiUrl}/${collection}/${encodeURIComponent(id)}?${WITHOUT_RELATED_DOCUMENTS}`,
      { credentials: "include" }
    );
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}
