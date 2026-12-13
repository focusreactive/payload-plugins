import type { VeEditedField } from "../../shared/protocol";
import { type OpenForm, fieldsOfForm } from "./formEdit";

import { uploadOf } from "../../shared/fieldWrite";
import { mediaDocumentAddressOf } from "../../shared/mediaApi";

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
