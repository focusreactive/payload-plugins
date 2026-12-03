import type { EndpointReply } from "../../shared/endpointCaller.js";
import type { VeEditedField, VeEndpointAnswerMessage } from "../../shared/protocol.js";
import type { EndpointRequest, UploadRequest } from "./pageMessages.js";

import { answerOf } from "../../shared/endpointAnswer.js";
import { NO_REPLY } from "../../shared/endpointCaller.js";
import { REQUEST_UNREADABLE } from "../../shared/fieldEdit.js";
import {
  payloadMediaApi,
  uploadingOnlyIntoTheCollectionOfTheField,
} from "../../shared/mediaApi.js";
import { isPlainObject } from "../../shared/plainObject.js";
import { VE_ENDPOINT_ANSWER_TYPE, VE_MEDIA_OPTIONS_PATH } from "../../shared/protocol.js";

type Fetch = typeof fetch;

const FIRST_PAGE = 1;

const TOO_LARGE: EndpointReply = { answer: { reason: REQUEST_UNREADABLE }, ok: false };

export const PROXIED_BODY_LIMIT_BYTES = 4 * 1024 * 1024;

export const PROXIED_UPLOAD_LIMIT_BYTES = 50 * 1024 * 1024;

const bytesOf = (body: string): number => new TextEncoder().encode(body).length;

const replyOf = async (sent: Promise<Response>): Promise<EndpointReply> => {
  try {
    const response = await sent;
    return { answer: await answerOf(response), ok: response.ok };
  } catch {
    return NO_REPLY;
  }
};

const postJson = async (fetchOf: Fetch, url: string, body: unknown): Promise<EndpointReply> => {
  const sent = JSON.stringify(body) ?? "";
  if (bytesOf(sent) > PROXIED_BODY_LIMIT_BYTES) return TOO_LARGE;
  return replyOf(
    fetchOf(url, {
      body: sent,
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      method: "POST",
    })
  );
};

const uploadCollectionOf = async (
  fetchOf: Fetch,
  apiUrl: string,
  field: VeEditedField
): Promise<unknown> => {
  const options = { ...field, page: FIRST_PAGE, search: "" };
  const reply = await postJson(fetchOf, `${apiUrl}${VE_MEDIA_OPTIONS_PATH}`, options);
  return reply.ok && isPlainObject(reply.answer) ? reply.answer.collection : null;
};

const upload = async (
  fetchOf: Fetch,
  apiUrl: string,
  { collection, field, file }: UploadRequest
): Promise<EndpointReply> => {
  if (file.size > PROXIED_UPLOAD_LIMIT_BYTES) return TOO_LARGE;
  const api = uploadingOnlyIntoTheCollectionOfTheField(
    payloadMediaApi(() => apiUrl, { fetch: (input, init) => fetchOf(input, init) }),
    (asked) => uploadCollectionOf(fetchOf, apiUrl, asked)
  );
  try {
    return await api.upload(field, collection, file);
  } catch {
    return NO_REPLY;
  }
};

export async function answerEndpointRequest(
  request: EndpointRequest,
  apiUrl: string,
  tell: (answer: VeEndpointAnswerMessage) => void,
  fetchOf: Fetch = fetch
): Promise<void> {
  const { answer, ok } =
    "file" in request
      ? await upload(fetchOf, apiUrl, request)
      : await postJson(fetchOf, `${apiUrl}${request.path}`, request.body);
  tell({ answer, ok, requestId: request.requestId, type: VE_ENDPOINT_ANSWER_TYPE });
}
