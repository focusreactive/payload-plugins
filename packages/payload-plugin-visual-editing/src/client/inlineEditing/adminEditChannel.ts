import type { EndpointCaller, EndpointReply } from "../../shared/endpointCaller.js";
import type { SaveRefusal } from "../../shared/fieldEdit.js";
import type { MediaApi } from "../../shared/mediaApi.js";
import type { PlainObject } from "../../shared/plainObject.js";
import type {
  VeDocument,
  VeDocumentWrittenMessage,
  VeEditedField,
  VeEditorState,
  VeEndpointRequestMessage,
  VeFieldEditMessage,
  VeMediaOptionsRequestMessage,
  VeMediaUploadMessage,
  VePickMediaMessage,
  VeRichTextEditEndedMessage,
  VeRichTextEditMessage,
  VeRichTextStateRequestMessage,
  VePickedMedia,
  VeRowOperationMessage,
  VeRowOptionsRequestMessage,
} from "../../shared/protocol.js";
import type { RowExecutor } from "../rows/rowExecutor.js";
import type { VeRichTextFormats } from "../../shared/richText/formats.js";
import type { SavedDocument } from "../saveEvents.js";

import { NO_REPLY, timeLimitOfPath } from "../../shared/endpointCaller.js";
import { readEditedField, readRichTextEdit, readSaveRefusal } from "../../shared/fieldEdit.js";
import { readPickedMediaAnswer } from "../../shared/mediaOption.js";
import {
  VE_BLOCK_TEMPLATES_PATH,
  VE_DOCUMENT_NOT_SAVED_TYPE,
  VE_DOCUMENT_SAVED_TYPE,
  VE_ENDPOINT_ANSWER_TYPE,
  VE_ENDPOINT_REQUEST_TYPE,
  VE_FIELD_EDIT_REFUSED_TYPE,
  VE_FIELD_PATCH_TYPE,
  VE_FIELD_SNAPSHOT_TYPE,
  VE_MEDIA_OPTIONS_ANSWER_TYPE,
  VE_MEDIA_OPTIONS_PATH,
  VE_MEDIA_OPTIONS_REQUEST_TYPE,
  VE_MEDIA_PICK_CANCELLED_TYPE,
  VE_MEDIA_PICKED_TYPE,
  VE_MEDIA_UPLOAD_ANSWER_TYPE,
  VE_MEDIA_UPLOAD_THROUGH_THE_ADMIN,
  VE_MEDIA_UPLOAD_TYPE,
  VE_RICH_TEXT_STATE_REFUSED_TYPE,
  VE_RICH_TEXT_STATE_TYPE,
  VE_RICH_TEXT_STRUCTURE_TYPE,
  VE_ROW_OPERATION_ANSWER_TYPE,
  VE_ROW_OPERATION_TYPE,
  VE_ROW_OPTIONS_ANSWER_TYPE,
  VE_ROW_OPTIONS_REQUEST_TYPE,
  VE_ROW_PREPARE_TYPE,
} from "../../shared/protocol.js";
import {
  readBlockTemplateOptions,
  readRowOperationAnswer,
  readRowOptions,
} from "../../shared/rowOperation.js";
import { readFormats } from "../../shared/richText/formats.js";
import { editedFieldAddressOf, isVeDocument, veDocumentOf } from "../../shared/veDocument.js";
import { adminOriginOf, hearTheAdmin } from "../adminWindow.js";
import { savedDocumentOf } from "../saveEvents.js";

export const MEDIA_PICK_TIME_LIMIT_MS = 60_000;

export const RICH_TEXT_STATE_TIME_LIMIT_MS = 10_000;

export const MEDIA_API_TIME_LIMIT_MS = 60_000;

export const ROW_ANSWER_TIME_LIMIT_MS = 5000;

export const ROW_ADD_ANSWER_TIME_LIMIT_MS = 10_000;

export const CLOSED_ADMIN_CHECK_MS = 500;

export type VeToldOfAnEdit =
  | VeDocumentWrittenMessage
  | VeFieldEditMessage
  | VeRichTextEditMessage
  | VeRichTextEditEndedMessage;

export type AnsweredRichText = { state: VeEditorState; formats: VeRichTextFormats };

export type AdminAnswers<Answer> = {
  answered(answer: Answer): void;
  refused(refusal: SaveRefusal): void;
  cancelled?(): void;
};

export interface AdminRequests<Request extends VeEditedField, Answer> {
  ask(adminWindow: Window, request: Request, answers: AdminAnswers<Answer>): void;
  isAsked(field: VeEditedField, adminWindow?: Window): boolean;
  forget(field: VeEditedField): void;
}

export type DocumentNews = { document: SavedDocument; isSave: boolean };

export interface AdminEditChannel {
  mediaPicks: AdminRequests<VePickMediaMessage, VePickedMedia>;
  richTextStates: AdminRequests<VeRichTextStateRequestMessage, AnsweredRichText>;
  mediaApiOf(adminWindow: Window): MediaApi;
  endpointOf(adminWindow: Window): EndpointCaller;
  endpointMediaApiOf(adminWindow: Window): MediaApi;
  rowsOf(adminWindow: Window): RowExecutor;
  tell(adminWindow: Window, message: VeToldOfAnEdit): void;
  onRefusedEdit(listener: (field: VeEditedField, refusal: SaveRefusal) => void): () => void;
  onDocumentNews(listener: (news: DocumentNews) => void): () => void;
  onNotSaved(listener: (document: VeDocument) => void): () => void;
  dispose(): void;
}

type Answering<Answer> = {
  timeLimitMs: number;
  takesLateAnswers: boolean;
  answerType: string;
  refusalType: string;
  cancelType?: string;
  read(message: PlainObject): Answer | null;
};

type Asked<Answer> = { adminWindow: Window; askedAt: number; answers: AdminAnswers<Answer> };

type Requests<Request extends VeEditedField, Answer> = AdminRequests<Request, Answer> & {
  hear(message: PlainObject): void;
};

type RequestOfTheAdmin =
  | Omit<VeMediaOptionsRequestMessage, "requestId">
  | Omit<VeMediaUploadMessage, "requestId">
  | Omit<VeEndpointRequestMessage, "requestId">
  | Omit<VeRowOperationMessage, "requestId">
  | Omit<VeRowOptionsRequestMessage, "requestId">;

type AskedOfTheAdmin = {
  answerType: string;
  watch: ReturnType<typeof setInterval>;
  resolve(answer: PlainObject | null): void;
};

const ANSWER_TYPE_OF: Record<RequestOfTheAdmin["type"], string> = {
  [VE_ENDPOINT_REQUEST_TYPE]: VE_ENDPOINT_ANSWER_TYPE,
  [VE_MEDIA_OPTIONS_REQUEST_TYPE]: VE_MEDIA_OPTIONS_ANSWER_TYPE,
  [VE_MEDIA_UPLOAD_TYPE]: VE_MEDIA_UPLOAD_ANSWER_TYPE,
  [VE_ROW_OPERATION_TYPE]: VE_ROW_OPERATION_ANSWER_TYPE,
  [VE_ROW_OPTIONS_REQUEST_TYPE]: VE_ROW_OPTIONS_ANSWER_TYPE,
};

const endpointReplyOf = (message: PlainObject | null): EndpointReply =>
  message ? { answer: message.answer, ok: message.ok === true } : NO_REPLY;

const NEWS_OF_A_DOCUMENT: ReadonlySet<unknown> = new Set([
  VE_RICH_TEXT_STRUCTURE_TYPE,
  VE_FIELD_PATCH_TYPE,
  VE_FIELD_SNAPSHOT_TYPE,
  VE_DOCUMENT_SAVED_TYPE,
]);

const MEDIA_PICK: Answering<VePickedMedia> = {
  answerType: VE_MEDIA_PICKED_TYPE,
  cancelType: VE_MEDIA_PICK_CANCELLED_TYPE,
  read: readPickedMediaAnswer,
  refusalType: VE_FIELD_EDIT_REFUSED_TYPE,
  takesLateAnswers: true,
  timeLimitMs: MEDIA_PICK_TIME_LIMIT_MS,
};

const readAnsweredRichText = (message: PlainObject): AnsweredRichText | null => {
  const edit = readRichTextEdit(message);
  const formats = readFormats(message.formats);
  return edit && formats ? { formats, state: edit.state } : null;
};

const RICH_TEXT_STATE: Answering<AnsweredRichText> = {
  answerType: VE_RICH_TEXT_STATE_TYPE,
  read: readAnsweredRichText,
  refusalType: VE_RICH_TEXT_STATE_REFUSED_TYPE,
  takesLateAnswers: false,
  timeLimitMs: RICH_TEXT_STATE_TIME_LIMIT_MS,
};

const listen = <Listener>(listeners: Set<Listener>, listener: Listener) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

function createRequests<Request extends VeEditedField, Answer>(
  answering: Answering<Answer>,
  post: (adminWindow: Window, message: Request) => void
): Requests<Request, Answer> {
  const asked = new Map<string, Asked<Answer>>();

  const isStillAsked = (address: string, adminWindow?: Window): boolean => {
    const open = asked.get(address);
    return (
      open !== undefined &&
      (adminWindow === undefined || open.adminWindow === adminWindow) &&
      !open.adminWindow.closed &&
      Date.now() - open.askedAt < answering.timeLimitMs
    );
  };

  const take = (message: PlainObject): AdminAnswers<Answer> | null => {
    const field = readEditedField(message);
    const address = field && editedFieldAddressOf(field);
    const open = address && asked.get(address);
    if (!address || !open) return null;
    const isInTime = answering.takesLateAnswers || isStillAsked(address);
    asked.delete(address);
    return isInTime ? open.answers : null;
  };

  return {
    ask(adminWindow, request, answers) {
      const address = editedFieldAddressOf(request);
      if (isStillAsked(address, adminWindow)) return;
      asked.set(address, { adminWindow, answers, askedAt: Date.now() });
      post(adminWindow, request);
    },
    forget(field) {
      asked.delete(editedFieldAddressOf(field));
    },
    hear(message) {
      if (message.type === answering.answerType) {
        const answer = answering.read(message);
        const answers = take(message);
        if (answer === null) answers?.refused(readSaveRefusal(message));
        else answers?.answered(answer);
      } else if (message.type === answering.refusalType) {
        take(message)?.refused(readSaveRefusal(message));
      } else if (answering.cancelType && message.type === answering.cancelType) {
        take(message)?.cancelled?.();
      }
    },
    isAsked: (field, adminWindow) => isStillAsked(editedFieldAddressOf(field), adminWindow),
  };
}

export function createAdminEditChannel(win: Window, adminOrigin: () => string): AdminEditChannel {
  const refusedEditListeners = new Set<(field: VeEditedField, refusal: SaveRefusal) => void>();
  const newsListeners = new Set<(news: DocumentNews) => void>();
  const notSavedListeners = new Set<(document: VeDocument) => void>();

  const tell = (adminWindow: Window, message: unknown) => {
    adminWindow.postMessage(message, adminOriginOf(adminOrigin(), win));
  };

  const mediaPicks = createRequests<VePickMediaMessage, VePickedMedia>(MEDIA_PICK, tell);
  const richTextStates = createRequests<VeRichTextStateRequestMessage, AnsweredRichText>(
    RICH_TEXT_STATE,
    tell
  );

  const askedOfTheAdmin = new Map<string, AskedOfTheAdmin>();
  let isDisposed = false;
  const requestIdPrefix = Math.random().toString(36).slice(2);
  let requestCount = 0;

  const settleRequest = (requestId: string, answer: PlainObject | null) => {
    const asked = askedOfTheAdmin.get(requestId);
    if (!asked) return;
    clearInterval(asked.watch);
    askedOfTheAdmin.delete(requestId);
    asked.resolve(answer);
  };

  const askTheAdmin = (
    adminWindow: Window,
    request: RequestOfTheAdmin,
    timeLimitMs = MEDIA_API_TIME_LIMIT_MS
  ) =>
    new Promise<PlainObject | null>((resolve) => {
      if (isDisposed || adminWindow.closed) {
        resolve(null);
        return;
      }
      requestCount += 1;
      const requestId = `${requestIdPrefix}-${requestCount}`;
      const askedAt = Date.now();
      const watch = setInterval(() => {
        const isOverdue = Date.now() - askedAt >= timeLimitMs;
        if (adminWindow.closed || isOverdue) settleRequest(requestId, null);
      }, CLOSED_ADMIN_CHECK_MS);
      askedOfTheAdmin.set(requestId, {
        answerType: ANSWER_TYPE_OF[request.type],
        resolve,
        watch,
      });
      tell(adminWindow, { ...request, requestId });
    });

  const hearAnswerOfARequest = (message: PlainObject) => {
    const { requestId, type } = message;
    if (typeof requestId !== "string") return;
    if (askedOfTheAdmin.get(requestId)?.answerType !== type) return;
    settleRequest(requestId, message);
  };

  const mediaApiOf = (adminWindow: Window): MediaApi => ({
    list: async (request) =>
      endpointReplyOf(
        await askTheAdmin(adminWindow, { ...request, type: VE_MEDIA_OPTIONS_REQUEST_TYPE })
      ),
    upload: async (field, collection, file) =>
      endpointReplyOf(
        await askTheAdmin(adminWindow, { ...field, collection, file, type: VE_MEDIA_UPLOAD_TYPE })
      ),
  });

  const endpointOf = (adminWindow: Window): EndpointCaller => ({
    post: async (path, body) =>
      endpointReplyOf(
        await askTheAdmin(
          adminWindow,
          { body, path, type: VE_ENDPOINT_REQUEST_TYPE },
          timeLimitOfPath(path)
        )
      ),
  });

  const endpointMediaApiOf = (adminWindow: Window): MediaApi => ({
    list: async (request) => endpointOf(adminWindow).post(VE_MEDIA_OPTIONS_PATH, request),
    upload: async (field, collection, file) =>
      endpointReplyOf(
        await askTheAdmin(adminWindow, {
          body: { ...field, collection },
          file,
          path: VE_MEDIA_UPLOAD_THROUGH_THE_ADMIN,
          type: VE_ENDPOINT_REQUEST_TYPE,
        })
      ),
  });

  const rowsOf = (adminWindow: Window): RowExecutor => ({
    operate: async (field, operation) =>
      readRowOperationAnswer(
        await askTheAdmin(
          adminWindow,
          { ...field, operation, type: VE_ROW_OPERATION_TYPE },
          operation.type === "add" ? ROW_ADD_ANSWER_TIME_LIMIT_MS : ROW_ANSWER_TIME_LIMIT_MS
        )
      ),
    async optionsOf(field, rowId) {
      const answer = await askTheAdmin(
        adminWindow,
        { ...field, type: VE_ROW_OPTIONS_REQUEST_TYPE, ...(rowId !== undefined && { rowId }) },
        ROW_ANSWER_TIME_LIMIT_MS
      );
      return readRowOptions(answer?.options);
    },
    prepare(field, row) {
      if (!adminWindow.closed) tell(adminWindow, { ...field, ...row, type: VE_ROW_PREPARE_TYPE });
    },
    async templatesOf(field) {
      const { answer, ok } = endpointReplyOf(
        await askTheAdmin(
          adminWindow,
          { body: field, path: VE_BLOCK_TEMPLATES_PATH, type: VE_ENDPOINT_REQUEST_TYPE },
          ROW_ANSWER_TIME_LIMIT_MS
        )
      );
      return ok ? readBlockTemplateOptions(answer) : null;
    },
  });

  const hearRefusedEdit = (message: PlainObject) => {
    const refused = readEditedField(message);
    if (!refused) return;
    for (const listener of refusedEditListeners) listener(refused, readSaveRefusal(message));
  };

  const stopHearing = hearTheAdmin(win, adminOrigin, (message) => {
    mediaPicks.hear(message);
    richTextStates.hear(message);
    hearAnswerOfARequest(message);
    if (message.type === VE_FIELD_EDIT_REFUSED_TYPE) hearRefusedEdit(message);
    if (message.type === VE_DOCUMENT_NOT_SAVED_TYPE && isVeDocument(message)) {
      for (const listener of notSavedListeners) listener(veDocumentOf(message));
    }
    if (!NEWS_OF_A_DOCUMENT.has(message.type)) return;
    const news = {
      document: savedDocumentOf(message),
      isSave: message.type === VE_DOCUMENT_SAVED_TYPE,
    };
    for (const listener of newsListeners) listener(news);
  });

  return {
    dispose() {
      isDisposed = true;
      stopHearing();
      for (const requestId of askedOfTheAdmin.keys()) settleRequest(requestId, null);
      refusedEditListeners.clear();
      newsListeners.clear();
      notSavedListeners.clear();
    },
    endpointMediaApiOf,
    endpointOf,
    mediaApiOf,
    mediaPicks,
    onDocumentNews: (listener) => listen(newsListeners, listener),
    onNotSaved: (listener) => listen(notSavedListeners, listener),
    onRefusedEdit: (listener) => listen(refusedEditListeners, listener),
    richTextStates,
    rowsOf,
    tell,
  };
}
