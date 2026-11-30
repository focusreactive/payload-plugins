import type { VeEditedField, VeMediaApiAnswer, VeMediaOptionsRequest } from "./protocol.js";

import { jsonOf } from "./endpointAnswer.js";
import { NOT_EDITABLE } from "./fieldEdit.js";
import { VE_MEDIA_OPTIONS_PATH } from "./protocol.js";

export interface MediaApi {
  list(request: VeMediaOptionsRequest): Promise<VeMediaApiAnswer>;
  upload(field: VeEditedField, collection: string, file: File): Promise<VeMediaApiAnswer>;
}

export type UploadCollectionOf = (field: VeEditedField) => Promise<unknown>;

export const MEDIA_REFUSED: VeMediaApiAnswer = { answer: { reason: NOT_EDITABLE }, ok: false };

const UPLOADED_FILE_FIELD = "file";

const WITHOUT_RELATED_DOCUMENTS = "depth=0";

const collectionAddressOf = (payloadApi: string, collection: string): string =>
  `${payloadApi}/${encodeURIComponent(collection)}`;

export const mediaDocumentAddressOf = (
  payloadApi: string,
  collection: string,
  id: number | string
): string =>
  `${collectionAddressOf(payloadApi, collection)}/${encodeURIComponent(id)}?${WITHOUT_RELATED_DOCUMENTS}`;

const answerOf = async (response: Response): Promise<VeMediaApiAnswer> => ({
  answer: await jsonOf(response),
  ok: response.ok,
});

export const payloadMediaApi = (
  getPayloadApi: () => string,
  win: Pick<Window, "fetch"> = window
): MediaApi => ({
  async list(request) {
    return answerOf(
      await win.fetch(`${getPayloadApi()}${VE_MEDIA_OPTIONS_PATH}`, {
        body: JSON.stringify(request),
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        method: "POST",
      })
    );
  },
  async upload(_field, collection, file) {
    const body = new FormData();
    body.append(UPLOADED_FILE_FIELD, file);
    const address = collectionAddressOf(getPayloadApi(), collection);
    return answerOf(
      await win.fetch(`${address}?${WITHOUT_RELATED_DOCUMENTS}`, {
        body,
        credentials: "include",
        method: "POST",
      })
    );
  },
});

export const uploadingOnlyIntoTheCollectionOfTheField = (
  api: MediaApi,
  uploadCollectionOf: UploadCollectionOf
): MediaApi => ({
  list: (request) => api.list(request),
  async upload(field, collection, file) {
    const isTaken = (await uploadCollectionOf(field)) === collection;
    return isTaken ? api.upload(field, collection, file) : MEDIA_REFUSED;
  },
});
