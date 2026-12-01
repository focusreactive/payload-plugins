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

export function createAdminForms(win: Window, adminOrigin: () => string): AdminForms {
  const listeners = new Set<() => void>();
  let told: ToldForms | null = null;

  const stopHearing = hearTheAdmin(win, adminOrigin, (message) => {
    const forms = readToldForms(message);
    if (!forms) return;
    told = forms;
    for (const listener of listeners) listener();
  });

  const opener = isFramedByAdmin(win) ? null : findAdminWindow(win);
  const request: VeOpenFormsRequestMessage = { type: VE_OPEN_FORMS_REQUEST_TYPE };
  opener?.postMessage(request, adminOriginOf(adminOrigin(), win));

  return {
    dispose() {
      stopHearing();
      listeners.clear();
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
