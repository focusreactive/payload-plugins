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
  VE_ADMIN_UNLOADED_TYPE,
  VE_OPEN_FORMS_REQUEST_TYPE,
  VE_OPEN_FORMS_TYPE,
} from "../../shared/protocol.js";
import { documentAddressOf, isVeDocument, veDocumentOf } from "../../shared/veDocument.js";
import { adminOriginOf, findAdminWindow, hearTheAdmin, isFramedByAdmin } from "../adminWindow.js";

export type AdminFormRoute = "form" | "endpoint" | "admin" | "unknown";

export interface AdminForms {
  routeOf(document: VeDocument): AdminFormRoute;
  isKnown(): boolean;
  hasGoneSilent(): boolean;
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

export const ASK_AGAIN_MS = 300;

const ASKS_BEFORE_GIVING_UP = 6;

export const OPENER_ASKED_EVERY_MS = 3000;

export const ASKS_LEFT_UNANSWERED = 5;

export function createAdminForms(win: Window, adminOrigin: () => string): AdminForms {
  const listeners = new Set<() => void>();
  let told: ToldForms | null = null;
  let unanswered = 0;
  let isSilent = false;
  let askingAgain: ReturnType<typeof setInterval> | undefined;

  const keepAsking = () => {
    clearInterval(askingAgain);
    askingAgain = opener ? setInterval(askTheOpener, OPENER_ASKED_EVERY_MS) : undefined;
  };

  const forgetTheForms = () => {
    told = null;
    isSilent = true;
    for (const listener of listeners) listener();
  };

  const hearTheAdminUnload = (event: MessageEvent) => {
    const isFromTheAdmin =
      event.origin === adminOriginOf(adminOrigin(), win) &&
      (event.source === null || event.source === findAdminWindow(win));
    if (isFromTheAdmin && isPlainObject(event.data) && event.data.type === VE_ADMIN_UNLOADED_TYPE) {
      forgetTheForms();
    }
  };
  win.addEventListener("message", hearTheAdminUnload);

  const stopHearing = hearTheAdmin(win, adminOrigin, (message) => {
    const forms = readToldForms(message);
    if (!forms) return;
    const isNews = !told || signatureOf(told) !== signatureOf(forms);
    told = forms;
    unanswered = 0;
    isSilent = false;
    keepAsking();
    if (isNews) for (const listener of listeners) listener();
  });

  const opener = isFramedByAdmin(win) ? null : findAdminWindow(win);
  const request: VeOpenFormsRequestMessage = { type: VE_OPEN_FORMS_REQUEST_TYPE };
  const ask = () => opener?.postMessage(request, adminOriginOf(adminOrigin(), win));

  const askTheOpener = () => {
    if (!opener || opener.closed) return;
    if (told && unanswered >= ASKS_LEFT_UNANSWERED) forgetTheForms();
    unanswered += 1;
    ask();
  };

  askTheOpener();
  let asked = 1;
  const asking = opener
    ? setInterval(() => {
        asked += 1;
        if (told !== null || opener.closed || asked > ASKS_BEFORE_GIVING_UP) clearInterval(asking);
        else ask();
      }, ASK_AGAIN_MS)
    : undefined;
  keepAsking();

  return {
    dispose() {
      clearInterval(asking);
      stopHearing();
      win.removeEventListener("message", hearTheAdminUnload);
      clearInterval(askingAgain);
      listeners.clear();
    },
    hasGoneSilent: () => isSilent,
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
