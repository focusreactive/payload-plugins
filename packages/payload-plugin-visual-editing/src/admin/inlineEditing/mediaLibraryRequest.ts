import type { MediaApi } from "../../shared/mediaApi.js";
import type {
  VeMediaApiAnswer,
  VeMediaOptionsAnswerMessage,
  VeMediaUploadAnswerMessage,
} from "../../shared/protocol.js";
import type { MediaLibraryRequest } from "./pageMessages.js";
import type { OpenDocumentForm } from "./useOpenDocumentForm.js";

import { MEDIA_REFUSED, uploadingOnlyIntoTheCollectionOfTheField } from "../../shared/mediaApi.js";
import {
  VE_MEDIA_OPTIONS_ANSWER_TYPE,
  VE_MEDIA_UPLOAD_ANSWER_TYPE,
  VE_MEDIA_UPLOAD_TYPE,
} from "../../shared/protocol.js";
import { mediaPickOf } from "./mediaPick.js";

const UNANSWERED: VeMediaApiAnswer = { answer: null, ok: false };

const askedOf = async (request: MediaLibraryRequest, api: MediaApi) => {
  try {
    if (request.type === VE_MEDIA_UPLOAD_TYPE) {
      return await api.upload(request.field, request.collection, request.file);
    }
    return await api.list(request.options);
  } catch {
    return UNANSWERED;
  }
};

export async function answerMediaLibraryRequest(
  request: MediaLibraryRequest,
  form: OpenDocumentForm,
  api: MediaApi
): Promise<void> {
  const tell = (answer: VeMediaApiAnswer) => {
    const message: VeMediaOptionsAnswerMessage | VeMediaUploadAnswerMessage =
      request.type === VE_MEDIA_UPLOAD_TYPE
        ? { ...answer, requestId: request.requestId, type: VE_MEDIA_UPLOAD_ANSWER_TYPE }
        : { ...answer, requestId: request.requestId, type: VE_MEDIA_OPTIONS_ANSWER_TYPE };
    form.tell(message);
  };
  const collection = form.held((open) => mediaPickOf(request.field, open))?.collection;
  if (collection === undefined) {
    tell(MEDIA_REFUSED);
    return;
  }
  tell(
    await askedOf(
      request,
      uploadingOnlyIntoTheCollectionOfTheField(api, () => Promise.resolve(collection))
    )
  );
}
