import type {
  VeAdminCapability,
  VeAdminUnloadedMessage,
  VeDocument,
  VeDocumentSavedMessage,
  VeOpenFormsMessage,
} from "../shared/protocol.js";
import type { PreviewPage } from "./previewPages.js";

import { isMessageFrom } from "../shared/messageSource.js";
import { isPlainObject } from "../shared/plainObject.js";
import {
  VE_DOCUMENT_SAVED_TYPE,
  VE_DOCUMENT_WRITTEN_TYPE,
  VE_OPEN_FORMS_REQUEST_TYPE,
  VE_OPEN_FORMS_TYPE,
} from "../shared/protocol.js";
import { isVeDocument, veDocumentOf } from "../shared/veDocument.js";
import { answerEndpointRequest } from "./inlineEditing/endpointProxy.js";
import { endpointRequestOf } from "./inlineEditing/pageMessages.js";

export const ROW_CAPABILITIES: readonly VeAdminCapability[] = [
  "rows",
  "templates",
  "row-endpoints",
];

type LeftPage = { origin: string; window: Window };

export type LeftPreviewPagesDeps = {
  apiUrl: () => string;
  openDocuments: () => VeDocument[];
  supports: readonly VeAdminCapability[];
  fetchOf?: typeof fetch;
};

export interface LeftPreviewPages {
  leave(page: PreviewPage): void;
  return(page: PreviewPage): void;
  hear(event: MessageEvent): boolean;
  tellOpenForms(): void;
  tell(message: VeAdminUnloadedMessage): void;
}

const savedMessageOf = (message: unknown): VeDocumentSavedMessage | null => {
  if (!isPlainObject(message) || message.type !== VE_DOCUMENT_WRITTEN_TYPE) return null;
  if (!isVeDocument(message)) return null;
  const { locale } = message;
  return {
    ...veDocumentOf(message),
    ...(typeof locale === "string" && { locale }),
    type: VE_DOCUMENT_SAVED_TYPE,
  };
};

export function createLeftPreviewPages({
  apiUrl,
  fetchOf,
  openDocuments,
  supports,
}: LeftPreviewPagesDeps): LeftPreviewPages {
  const left = new Set<LeftPage>();

  const forget = (shown: Window | null) => {
    for (const page of left) if (page.window === shown || page.window.closed) left.delete(page);
  };

  const tellOpenForms = ({ origin, window: shown }: LeftPage) => {
    const told: VeOpenFormsMessage = {
      open: openDocuments(),
      supports: [...supports],
      takesEdits: null,
      type: VE_OPEN_FORMS_TYPE,
    };
    shown.postMessage(told, origin);
  };

  const pageOf = (event: MessageEvent): LeftPage | null => {
    for (const page of left) {
      if (!page.window.closed && isMessageFrom(event, page.origin, page.window)) return page;
    }
    return null;
  };

  return {
    hear(event) {
      const page = pageOf(event);
      if (!page) return false;
      const { data } = event;
      if (isPlainObject(data) && data.type === VE_OPEN_FORMS_REQUEST_TYPE) {
        tellOpenForms(page);
        return true;
      }
      const request = endpointRequestOf(data);
      if (request) {
        const tell = (answer: unknown) => page.window.postMessage(answer, page.origin);
        void answerEndpointRequest(request, apiUrl(), tell, fetchOf);
        return true;
      }
      const saved = savedMessageOf(data);
      if (saved) page.window.postMessage(saved, page.origin);
      return saved !== null;
    },
    leave({ getWindow, origin }) {
      const shown = getWindow();
      forget(shown);
      if (!shown || shown.closed) return;
      const page = { origin, window: shown };
      left.add(page);
      tellOpenForms(page);
    },
    return({ getWindow }) {
      forget(getWindow());
    },
    tellOpenForms() {
      for (const page of left) if (!page.window.closed) tellOpenForms(page);
    },
    tell(message) {
      for (const { origin, window: shown } of left) {
        if (!shown.closed) shown.postMessage(message, origin);
      }
    },
  };
}
