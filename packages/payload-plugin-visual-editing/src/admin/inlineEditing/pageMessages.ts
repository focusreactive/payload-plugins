import type {
  VeEditedField,
  VeEditorState,
  VeFieldEdit,
  VeLiveDocument,
  VeMediaOptionsRequest,
  VeNewRow,
  VeRowOperation,
  VeRowsField,
} from "../../shared/protocol.js";

import { readEditedField, readFieldEdit, readRichTextEdit } from "../../shared/fieldEdit.js";
import { isPlainObject } from "../../shared/plainObject.js";
import {
  VE_BLOCK_TEMPLATES_PATH,
  VE_DOCUMENTS_PATH,
  VE_ENDPOINT_REQUEST_TYPE,
  VE_FIELD_EDIT_PATH,
  VE_FIELD_EDIT_TYPE,
  VE_FIELDS_RENDERED_TYPE,
  VE_FRAME_HELLO_TYPE,
  VE_MEDIA_OPTIONS_PATH,
  VE_MEDIA_OPTIONS_REQUEST_TYPE,
  VE_MEDIA_UPLOAD_THROUGH_THE_ADMIN,
  VE_MEDIA_UPLOAD_TYPE,
  VE_OPEN_FORMS_REQUEST_TYPE,
  VE_PICK_MEDIA_TYPE,
  VE_RICH_TEXT_EDIT_ENDED_TYPE,
  VE_RICH_TEXT_EDIT_TYPE,
  VE_RICH_TEXT_STATE_REQUEST_TYPE,
  VE_RICH_TEXT_VALUE_PATH,
  VE_ROW_OPERATION_PATH,
  VE_ROW_OPTIONS_PATH,
  VE_ROW_OPERATION_TYPE,
  VE_ROW_OPTIONS_REQUEST_TYPE,
  VE_ROW_PREPARE_TYPE,
} from "../../shared/protocol.js";
import { readRowOperation, readRowsField } from "../../shared/rowOperation.js";
import { documentAddressOf, idOf } from "../../shared/veDocument.js";

type JsonRequest = { requestId: string; path: string; body: unknown };

export type UploadRequest = {
  requestId: string;
  field: VeEditedField;
  collection: string;
  file: File;
};

export type EndpointRequest = JsonRequest | UploadRequest;

type Asked = { requestId: string; field: VeEditedField };

export type MediaLibraryRequest =
  | (Asked & { type: typeof VE_MEDIA_OPTIONS_REQUEST_TYPE; options: VeMediaOptionsRequest })
  | (Asked & { type: typeof VE_MEDIA_UPLOAD_TYPE; collection: string; file: File });

export type RowsRequest = { requestId: string; field: VeRowsField; isOfTheForm: boolean } & (
  | { type: typeof VE_ROW_OPERATION_TYPE; operation: VeRowOperation | null }
  | { type: typeof VE_ROW_OPTIONS_REQUEST_TYPE; rowId?: string }
);

export type PostedRichTextEdit = { field: VeEditedField; state: VeEditorState | null };

const PAGE_ANNOUNCEMENTS: ReadonlySet<unknown> = new Set([
  VE_FIELDS_RENDERED_TYPE,
  VE_FRAME_HELLO_TYPE,
  VE_OPEN_FORMS_REQUEST_TYPE,
]);

const PROXIED_PATHS: ReadonlySet<unknown> = new Set([
  VE_BLOCK_TEMPLATES_PATH,
  VE_DOCUMENTS_PATH,
  VE_FIELD_EDIT_PATH,
  VE_MEDIA_OPTIONS_PATH,
  VE_RICH_TEXT_VALUE_PATH,
  VE_ROW_OPERATION_PATH,
  VE_ROW_OPTIONS_PATH,
]);

const EDITS_OF_A_FORM: ReadonlySet<unknown> = new Set([VE_FIELD_EDIT_TYPE, VE_RICH_TEXT_EDIT_TYPE]);

const isOfTheDocument = (field: VeEditedField, document: VeLiveDocument): boolean =>
  documentAddressOf(field) === documentAddressOf(document);

const messageOfDocument = <Field extends VeEditedField>(
  data: unknown,
  type: string,
  document: VeLiveDocument,
  read: (data: unknown) => Field | null
): Field | null => {
  if (!isPlainObject(data) || data.type !== type) return null;
  const field = read(data);
  return field && isOfTheDocument(field, document) ? field : null;
};

const fieldOfDocument = (
  data: unknown,
  type: string,
  document: VeLiveDocument
): VeEditedField | null => messageOfDocument(data, type, document, readEditedField);

export const isAnnouncedByThePage = (message: unknown): boolean =>
  isPlainObject(message) && PAGE_ANNOUNCEMENTS.has(message.type);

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

export const editOfDocument = (data: unknown, document: VeLiveDocument): VeFieldEdit | null =>
  messageOfDocument(data, VE_FIELD_EDIT_TYPE, document, readFieldEdit);

export function editOfAnotherDocument(
  data: unknown,
  document: VeLiveDocument
): VeEditedField | null {
  if (!isPlainObject(data) || !EDITS_OF_A_FORM.has(data.type)) return null;
  const field = readEditedField(data);
  return field && !isOfTheDocument(field, document) ? field : null;
}

export const pickOfDocument = (data: unknown, document: VeLiveDocument): VeEditedField | null =>
  fieldOfDocument(data, VE_PICK_MEDIA_TYPE, document);

export const chosenMediaOf = (data: unknown): number | string | null =>
  isPlainObject(data) ? idOf(data.mediaId) : null;

export function mediaLibraryRequestOf(
  data: unknown,
  document: VeLiveDocument
): MediaLibraryRequest | null {
  const field = readEditedField(data);
  if (!field || !isPlainObject(data) || typeof data.requestId !== "string") return null;
  if (documentAddressOf(field) !== documentAddressOf(document)) return null;
  const { page, requestId, search } = data;
  if (
    data.type === VE_MEDIA_OPTIONS_REQUEST_TYPE &&
    typeof page === "number" &&
    typeof search === "string"
  ) {
    return { field, options: { ...field, page, search }, requestId, type: data.type };
  }
  if (
    data.type === VE_MEDIA_UPLOAD_TYPE &&
    typeof data.collection === "string" &&
    data.file instanceof File
  ) {
    return { collection: data.collection, field, file: data.file, requestId, type: data.type };
  }
  return null;
}

export const stateRequestOfDocument = (
  data: unknown,
  document: VeLiveDocument
): VeEditedField | null => fieldOfDocument(data, VE_RICH_TEXT_STATE_REQUEST_TYPE, document);

export const endedEditOfDocument = (
  data: unknown,
  document: VeLiveDocument
): VeEditedField | null => fieldOfDocument(data, VE_RICH_TEXT_EDIT_ENDED_TYPE, document);

export function richTextEditOfDocument(
  data: unknown,
  document: VeLiveDocument
): PostedRichTextEdit | null {
  const field = fieldOfDocument(data, VE_RICH_TEXT_EDIT_TYPE, document);
  return field && { field, state: readRichTextEdit(data)?.state ?? null };
}

export type RowPreparation = { field: VeRowsField; row: VeNewRow };

const textOrNothing = (value: unknown): string | undefined =>
  typeof value === "string" && value !== "" ? value : undefined;

export function rowPreparationOf(data: unknown, document: VeLiveDocument): RowPreparation | null {
  if (!isPlainObject(data) || data.type !== VE_ROW_PREPARE_TYPE) return null;
  const field = readRowsField(data);
  if (!field || documentAddressOf(field) !== documentAddressOf(document)) return null;
  const blockType = textOrNothing(data.blockType);
  const templateId = textOrNothing(data.templateId);
  return {
    field,
    row: {
      ...(blockType !== undefined && { blockType }),
      ...(templateId !== undefined && { templateId }),
    },
  };
}

export function rowsRequestOf(data: unknown, document: VeLiveDocument): RowsRequest | null {
  const field = readRowsField(data);
  if (!field || !isPlainObject(data) || typeof data.requestId !== "string") return null;
  const asked = {
    field,
    isOfTheForm: documentAddressOf(field) === documentAddressOf(document),
    requestId: data.requestId,
  };
  if (data.type === VE_ROW_OPERATION_TYPE) {
    return { ...asked, operation: readRowOperation(data.operation), type: data.type };
  }
  if (data.type !== VE_ROW_OPTIONS_REQUEST_TYPE) return null;
  const { rowId } = data;
  return { ...asked, type: data.type, ...(typeof rowId === "string" && { rowId }) };
}
