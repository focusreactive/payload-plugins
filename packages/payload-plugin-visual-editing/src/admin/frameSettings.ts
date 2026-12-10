import type { FrameVisualEditing, VeFrameSettingsMessage } from "../shared/protocol.js";
import type { InterfaceTranslations } from "../translations/translate.js";
import type { PreviewPage } from "./previewPages.js";

import { frameVisualEditingOf } from "../shared/frameVisualEditing.js";
import { isMessageFrom } from "../shared/messageSource.js";
import { isPlainObject } from "../shared/plainObject.js";
import {
  DATA_VISUAL_EDITING_ADMIN_ATTR,
  OPAQUE_ORIGIN,
  VE_FRAME_HELLO_TYPE,
  VE_FRAME_SETTINGS_TYPE,
} from "../shared/protocol.js";

const ANY_ORIGIN = "*";

const framesOf = (doc: Document): HTMLIFrameElement[] => [...doc.querySelectorAll("iframe")];

const tell = (
  target: Window | null,
  origin: string,
  visualEditing: FrameVisualEditing,
  i18n?: InterfaceTranslations
): void => {
  const settings: VeFrameSettingsMessage = {
    type: VE_FRAME_SETTINGS_TYPE,
    visualEditing,
    ...(visualEditing === "on" && i18n ? { i18n } : {}),
  };
  target?.postMessage(settings, origin);
};

export function answerFrameHellos(win: Window, previewPages: ReadonlySet<PreviewPage>) {
  const destinations = new Map<HTMLIFrameElement, string>();
  let i18n: InterfaceTranslations | undefined;
  const answer = (event: MessageEvent) => {
    if (
      !isPlainObject(event.data) ||
      event.data.type !== VE_FRAME_HELLO_TYPE ||
      event.origin === OPAQUE_ORIGIN
    )
      return;

    const frame = framesOf(win.document).find(
      (candidate) => candidate.contentWindow === event.source
    );
    if (frame) {
      destinations.set(frame, event.origin);
      tell(frame.contentWindow, event.origin, frameVisualEditingOf(frame), i18n);
      return;
    }

    for (const page of previewPages) {
      const target = page.getWindow();
      if (target && isMessageFrom(event, page.origin, target))
        tell(target, page.origin, "on", i18n);
    }
  };

  const root = win.document.documentElement;
  root.setAttribute(DATA_VISUAL_EDITING_ADMIN_ATTR, "");
  win.addEventListener("message", answer);
  for (const frame of framesOf(win.document)) {
    tell(frame.contentWindow, ANY_ORIGIN, frameVisualEditingOf(frame));
  }
  return {
    dispose() {
      root.removeAttribute(DATA_VISUAL_EDITING_ADMIN_ATTR);
      win.removeEventListener("message", answer);
      destinations.clear();
    },
    setTranslations(translations: InterfaceTranslations | undefined) {
      i18n = translations;
      for (const [frame, origin] of destinations) {
        if (frame.isConnected) tell(frame.contentWindow, origin, frameVisualEditingOf(frame), i18n);
        else destinations.delete(frame);
      }
    },
    tellPreviewPage(page: PreviewPage) {
      const target = page.getWindow();
      if (!i18n || !target) return;
      const frame = framesOf(win.document).find((candidate) => candidate.contentWindow === target);
      tell(target, page.origin, frame ? frameVisualEditingOf(frame) : "on", i18n);
    },
  };
}
