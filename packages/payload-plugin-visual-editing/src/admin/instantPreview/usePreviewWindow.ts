import type { LivePreviewURLType } from "payload";

import { useLivePreviewContext } from "@payloadcms/ui";
import { isMessageFrom } from "../../shared/messageSource";

export type PreviewWindow = {
  getFrame: () => HTMLIFrameElement | null;
  getWindow: () => Window | null;
  origin: string | null;
  post: (messages: readonly unknown[]) => boolean;
  hear: (onMessage: (data: unknown) => void) => () => void;
};

const hearNothing = () => undefined;

const originOf = (url: LivePreviewURLType) => {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
};

export function usePreviewWindow(): PreviewWindow {
  const { iframeRef, isLivePreviewing, popupRef, previewWindowType, url } = useLivePreviewContext();
  const isPopup = previewWindowType === "popup";
  const origin = originOf(url);

  const getFrame = () => (isLivePreviewing && !isPopup ? iframeRef.current : null);

  const getWindow = () => {
    if (!isLivePreviewing) return null;
    const openWindow = isPopup ? popupRef?.current : iframeRef.current?.contentWindow;
    return openWindow ?? null;
  };

  const post = (messages: readonly unknown[]) => {
    const previewWindow = getWindow();
    if (!previewWindow || !origin) return false;
    for (const message of messages) previewWindow.postMessage(message, origin);
    return true;
  };

  const hear = (onMessage: (data: unknown) => void) => {
    if (!origin) return hearNothing;
    const hearPreviewPage = (event: MessageEvent) => {
      if (isMessageFrom(event, origin, getWindow())) onMessage(event.data);
    };
    window.addEventListener("message", hearPreviewPage);
    return () => window.removeEventListener("message", hearPreviewPage);
  };

  return { getFrame, getWindow, hear, origin, post };
}
