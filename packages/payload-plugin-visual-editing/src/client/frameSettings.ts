import type { VeFrameHelloMessage, VeFrameSettingsMessage } from "../shared/protocol.js";

import { frameVisualEditingOf } from "../shared/frameVisualEditing.js";
import { OPAQUE_ORIGIN, VE_FRAME_HELLO_TYPE, VE_FRAME_SETTINGS_TYPE } from "../shared/protocol.js";
import { adminOriginOf, findAdminWindow, hearTheAdmin } from "./adminWindow.js";

import { interfaceTranslationsOf } from "../translations/translate.js";

export const hearNothing = (): void => undefined;

const frameElementOf = (win: Window): Element | null => {
  try {
    return win.frameElement;
  } catch {
    return null;
  }
};

export const isTurnedOffByItsFrame = (win: Window): boolean => {
  const frame = frameElementOf(win);
  return frame !== null && frameVisualEditingOf(frame) === "off";
};

export function hearFrameSettings(
  win: Window,
  adminOrigin: () => string,
  onSettings: (settings: Omit<VeFrameSettingsMessage, "type">) => void
): () => void {
  const askedOrigin = adminOriginOf(adminOrigin(), win);
  const admin = findAdminWindow(win);
  if (!admin || askedOrigin === OPAQUE_ORIGIN) return hearNothing;
  const stop = hearTheAdmin(win, adminOrigin, (message) => {
    if (message.type !== VE_FRAME_SETTINGS_TYPE) return;
    if (message.visualEditing !== "on" && message.visualEditing !== "off") return;
    const i18n = interfaceTranslationsOf(message.i18n);
    onSettings({ visualEditing: message.visualEditing, i18n });
  });
  const hello: VeFrameHelloMessage = { type: VE_FRAME_HELLO_TYPE };
  admin.postMessage(hello, askedOrigin);
  return stop;
}
