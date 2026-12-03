import type { VeEditedField } from "../../shared/protocol.js";
import type { OpenForm } from "./formEdit.js";

import { uploadOf } from "../../shared/fieldWrite.js";
import { mediaDocumentAddressOf } from "../../shared/mediaApi.js";
import { fieldsOfForm } from "./formEdit.js";

export type MediaPick = { collection: string; field: VeEditedField; path: string };

type FetchMedia = (url: string, init: RequestInit) => Promise<Response>;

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
    const response = await fetchMedia(mediaDocumentAddressOf(apiUrl, collection, id), {
      credentials: "include",
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}
