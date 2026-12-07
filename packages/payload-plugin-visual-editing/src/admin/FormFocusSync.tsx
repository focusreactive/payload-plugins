"use client";

import { useDocumentDrawerContext, useDocumentInfo, useForm, useLocale } from "@payloadcms/ui";
import { useEffect, useRef } from "react";

import { type VeFocusBlockMessage, VE_FOCUS_BLOCK_TYPE } from "../shared/protocol.js";
import { isFocusOfARevealIn, isOpeningContainers } from "./expandAndFocus.js";
import { focusedTargetOf } from "./focusedBlock.js";
import { usePreviewWindow } from "./instantPreview/usePreviewWindow.js";
import { openDocumentOf } from "./openField/openDocument.js";

const SETTLE_MS = 150;

const EVENTS = ["focusin", "click"] as const;

const ANOTHER_DOCUMENT = ".doc-drawer";

const DRAWER = ".drawer, [role='dialog']";

const isInFormOfItsOwnDrawer = (target: Element): boolean => {
  const drawer = target.closest(DRAWER);
  const form = target.closest("form");
  return drawer !== null && form !== null && drawer.contains(form);
};

export function FormFocusSync({ syncScroll = true }: { syncScroll?: boolean }) {
  const { getFields } = useForm();
  const { id, collectionSlug, globalSlug } = useDocumentInfo();
  const { code: locale } = useLocale();
  const { post, origin } = usePreviewWindow();
  const isInDrawer = useDocumentDrawerContext().drawerSlug !== undefined;
  const latest = useRef({ collectionSlug, getFields, globalSlug, id, locale, post });

  useEffect(() => {
    latest.current = { collectionSlug, getFields, globalSlug, id, locale, post };
  });

  useEffect(() => {
    if (!syncScroll || !origin || isInDrawer) return;
    let lastPosted = "";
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
      const posted = JSON.stringify([document, focused.key, focused.scope]);
      if (!isFocus && posted === lastPosted) return;
      if (isFocus && target instanceof Element && isFocusOfARevealIn(target)) return;
      const message: VeFocusBlockMessage = {
        ...document,
        ...focused,
        ...(current.locale && { locale: current.locale }),
        type: VE_FOCUS_BLOCK_TYPE,
      };
      lastPosted = posted;
      current.post([message]);
    };
    const hear = (event: Event) => {
      const isFocus = event.type === "focusin";
      if (!isFocus && isOpeningContainers()) return;
      const { target } = event;
      if (
        target instanceof Element &&
        (target.closest(ANOTHER_DOCUMENT) || isInFormOfItsOwnDrawer(target))
      )
        return;
      clearTimeout(timer);
      timer = setTimeout(() => tell(target, isFocus), SETTLE_MS);
    };
    for (const name of EVENTS) document.addEventListener(name, hear, true);
    return () => {
      clearTimeout(timer);
      for (const name of EVENTS) document.removeEventListener(name, hear, true);
    };
  }, [isInDrawer, origin, syncScroll]);

  return null;
}
