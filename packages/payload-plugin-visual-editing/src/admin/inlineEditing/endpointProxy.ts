import type { EndpointReply } from "../../shared/endpointCaller.js";
import type { VeEditedField, VeEndpointAnswerMessage } from "../../shared/protocol.js";

import { jsonOf } from "../../shared/endpointAnswer.js";
import { NO_REPLY } from "../../shared/endpointCaller.js";
import { NOT_EDITABLE, readEditedField, REQUEST_UNREADABLE } from "../../shared/fieldEdit.js";
import { isPlainObject } from "../../shared/plainObject.js";
import {
  VE_DOCUMENTS_PATH,
  VE_ENDPOINT_ANSWER_TYPE,
  VE_ENDPOINT_REQUEST_TYPE,
  VE_FIELD_EDIT_PATH,
  VE_MEDIA_OPTIONS_PATH,
  VE_MEDIA_UPLOAD_THROUGH_THE_ADMIN,
  VE_RICH_TEXT_VALUE_PATH,
} from "../../shared/protocol.js";

type Fetch = typeof fetch;

type JsonRequest = { requestId: string; path: string; body: unknown };

type UploadRequest = { requestId: string; field: VeEditedField; collection: string; file: File };

export type EndpointRequest = JsonRequest | UploadRequest;

const PROXIED_PATHS: ReadonlySet<unknown> = new Set([
  VE_DOCUMENTS_PATH,
  VE_FIELD_EDIT_PATH,
  VE_MEDIA_OPTIONS_PATH,
  VE_RICH_TEXT_VALUE_PATH,
]);

const UPLOADED_FILE_FIELD = "file";

const WITHOUT_RELATED_DOCUMENTS = "depth=0";

const FIRST_PAGE = 1;

const REFUSED: EndpointReply = { answer: { reason: NOT_EDITABLE }, ok: false };

const TOO_LARGE: EndpointReply = { answer: { reason: REQUEST_UNREADABLE }, ok: false };

export const PROXIED_BODY_LIMIT_BYTES = 4 * 1024 * 1024;

export const PROXIED_UPLOAD_LIMIT_BYTES = 50 * 1024 * 1024;

const bytesOf = (body: string): number => new TextEncoder().encode(body).length;

const uploadRequestOf = (requestId: string, body: unknown, file: unknown) => {
  const field = readEditedField(body);
  if (!field || !isPlainObject(body) || typeof body.collection !== "string") return null;
  return file instanceof File ? { collection: body.collection, field, file, requestId } : null;
};

export function endpointRequestOf(data: unknown): EndpointRequest | null {
  if (!isPlainObject(data) || data.type !== VE_ENDPOINT_REQUEST_TYPE) return null;
  const { body, file, path, requestId } = data;
  if (typeof requestId !== "string") return null;
  if (path === VE_MEDIA_UPLOAD_THROUGH_THE_ADMIN) return uploadRequestOf(requestId, body, file);
  return typeof path === "string" && PROXIED_PATHS.has(path) ? { body, path, requestId } : null;
}

const replyOf = async (sent: Promise<Response>): Promise<EndpointReply> => {
  try {
    const response = await sent;
    return { answer: await jsonOf(response), ok: response.ok };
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
  if ((await uploadCollectionOf(fetchOf, apiUrl, field)) !== collection) return REFUSED;
  const body = new FormData();
  body.append(UPLOADED_FILE_FIELD, file);
  const url = `${apiUrl}/${encodeURIComponent(collection)}?${WITHOUT_RELATED_DOCUMENTS}`;
  return replyOf(fetchOf(url, { body, credentials: "include", method: "POST" }));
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
