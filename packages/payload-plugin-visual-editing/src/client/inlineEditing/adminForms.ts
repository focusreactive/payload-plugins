import type { PlainObject } from "../../shared/plainObject.js";
import type {
  VeAdminCapability,
  VeDocument,
  VeLiveDocument,
  VeOpenFormsRequestMessage,
} from "../../shared/protocol.js";

import { isPlainObject } from "../../shared/plainObject.js";
import {
  VE_ADMIN_CAPABILITIES,
  VE_OPEN_FORMS_REQUEST_TYPE,
  VE_OPEN_FORMS_TYPE,
} from "../../shared/protocol.js";
import { documentAddressOf, isVeDocument, veDocumentOf } from "../../shared/veDocument.js";
import { adminOriginOf, findAdminWindow, hearTheAdmin, isFramedByAdmin } from "../adminWindow.js";

export type AdminFormRoute = "form" | "endpoint" | "admin" | "unknown";

export interface AdminForms {
  routeOf(document: VeDocument): AdminFormRoute;
  isKnown(): boolean;
  onLost(listener: () => void): () => void;
  onFoundAgain(listener: () => void): () => void;
  takesEdits(): VeLiveDocument | null;
  supports(capability: VeAdminCapability): boolean;
  onTold(listener: () => void): () => void;
  dispose(): void;
}

type ToldForms = {
  takesEdits: VeLiveDocument | null;
  open: ReadonlySet<string>;
  supports: ReadonlySet<VeAdminCapability>;
};

const readDocument = (value: unknown): VeDocument | null =>
  isPlainObject(value) && isVeDocument(value) ? veDocumentOf(value) : null;

const readTakesEdits = (value: unknown): VeLiveDocument | null => {
  const document = readDocument(value);
  if (!document || !isPlainObject(value)) return null;
  return typeof value.locale === "string" ? { ...document, locale: value.locale } : document;
};

const readCapabilities = (value: unknown): Set<VeAdminCapability> =>
  new Set(
    VE_ADMIN_CAPABILITIES.filter((capability) => Array.isArray(value) && value.includes(capability))
  );

const readToldForms = (message: PlainObject): ToldForms | null => {
  if (message.type !== VE_OPEN_FORMS_TYPE || !Array.isArray(message.open)) return null;
  const open = new Set<string>();
  for (const value of message.open) {
    const document = readDocument(value);
    if (document) open.add(documentAddressOf(document));
  }
  return {
    open,
    supports: readCapabilities(message.supports),
    takesEdits: readTakesEdits(message.takesEdits),
  };
};

const signatureOf = ({ open, supports, takesEdits }: ToldForms): string =>
  JSON.stringify([[...open], [...supports], takesEdits]);

export const OPENER_ASKED_EVERY_MS = 3000;

export const ASKS_LEFT_UNANSWERED = 5;

export function createAdminForms(win: Window, adminOrigin: () => string): AdminForms {
  const listeners = new Set<() => void>();
  let told: ToldForms | null = null;
  let unanswered = 0;
  let isLost = false;

  const foundListeners = new Set<() => void>();

  const stopHearing = hearTheAdmin(win, adminOrigin, (message) => {
    const forms = readToldForms(message);
    if (!forms) return;
    const isNews = !told || signatureOf(told) !== signatureOf(forms);
    told = forms;
    unanswered = 0;
    if (isLost) {
      isLost = false;
      for (const listener of foundListeners) listener();
    }
    if (isNews) for (const listener of listeners) listener();
  });

  const opener = isFramedByAdmin(win) ? null : findAdminWindow(win);
  const request: VeOpenFormsRequestMessage = { type: VE_OPEN_FORMS_REQUEST_TYPE };
  const lostListeners = new Set<() => void>();

  const askTheOpener = () => {
    if (!opener || opener.closed) return;
    if (told && !isLost && unanswered >= ASKS_LEFT_UNANSWERED) {
      isLost = true;
      for (const listener of lostListeners) listener();
    }
    unanswered += 1;
    opener.postMessage(request, adminOriginOf(adminOrigin(), win));
  };

  askTheOpener();
  const askingAgain = opener ? setInterval(askTheOpener, OPENER_ASKED_EVERY_MS) : undefined;

  return {
    dispose() {
      stopHearing();
      clearInterval(askingAgain);
      listeners.clear();
      lostListeners.clear();
      foundListeners.clear();
    },
    onFoundAgain(listener) {
      foundListeners.add(listener);
      return () => {
        foundListeners.delete(listener);
      };
    },
    onLost(listener) {
      lostListeners.add(listener);
      return () => {
        lostListeners.delete(listener);
      };
    },
    isKnown: () => told !== null,
    routeOf(document) {
      if (!told) return "unknown";
      const address = documentAddressOf(document);
      if (told.takesEdits && documentAddressOf(told.takesEdits) === address) return "form";
      return told.open.has(address) ? "admin" : "endpoint";
    },
    onTold(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    supports: (capability) => told?.supports.has(capability) ?? false,
    takesEdits: () => told?.takesEdits ?? null,
  };
}
