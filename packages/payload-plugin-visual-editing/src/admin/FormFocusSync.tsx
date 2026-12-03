"use client";

import { useForm, useLocale } from "@payloadcms/ui";
import { useDocumentInfo } from "@payloadcms/ui";
import { useEffect, useRef } from "react";

import type { VeFocusBlockMessage } from "../shared/protocol.js";

import { VE_FOCUS_BLOCK_TYPE } from "../shared/protocol.js";
import { isFocusOfARevealIn, isOpeningContainers } from "./expandAndFocus.js";
import { focusedTargetOf } from "./focusedBlock.js";
import { usePreviewWindow } from "./instantPreview/usePreviewWindow.js";
import { openDocumentOf } from "./openField/openDocument.js";

const SETTLE_MS = 150;

const EVENTS = ["focusin", "click"] as const;

/**
 * Tells the Live Preview which block the editor works on in the form, so the page scrolls to it. A focus inside a
 * row of a blocks or array field and a click on the row's header both name the row; the deepest row wins.
 */
export function FormFocusSync({ syncScroll = true }: { syncScroll?: boolean }) {
  const { getFields } = useForm();
  const { id, collectionSlug, globalSlug } = useDocumentInfo();
  const { code: locale } = useLocale();
  const { post, origin } = usePreviewWindow();
  const latest = useRef({ collectionSlug, getFields, globalSlug, id, locale, post });

  useEffect(() => {
    latest.current = { collectionSlug, getFields, globalSlug, id, locale, post };
  });

  useEffect(() => {
    if (!syncScroll || !origin) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tell = (target: EventTarget | null, isFocus: boolean) => {
      const current = latest.current;
      const document = openDocumentOf({
        collectionSlug: current.collectionSlug,
        globalSlug: current.globalSlug,
        id: current.id,
      });
      const focused =
        target instanceof Element ? focusedTargetOf(target, current.getFields()) : null;
      if (!document || !focused) return;
      if (isFocus && target instanceof Element && isFocusOfARevealIn(target)) return;
      const message: VeFocusBlockMessage = {
        ...document,
        ...focused,
        ...(current.locale && { locale: current.locale }),
        type: VE_FOCUS_BLOCK_TYPE,
      };
      current.post([message]);
    };
    const hear = (event: Event) => {
      const isFocus = event.type === "focusin";
      // The clicks that open the containers on the way to a field the page asked for are the admin's own.
      if (!isFocus && isOpeningContainers()) return;
      const { target } = event;
      clearTimeout(timer);
      timer = setTimeout(() => tell(target, isFocus), SETTLE_MS);
    };
    for (const name of EVENTS) document.addEventListener(name, hear, true);
    return () => {
      clearTimeout(timer);
      for (const name of EVENTS) document.removeEventListener(name, hear, true);
    };
  }, [origin, syncScroll]);

  return null;
}
