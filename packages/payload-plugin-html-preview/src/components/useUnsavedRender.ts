"use client";

import { useAllFormFields, useConfig, useDocumentInfo, useFormModified } from "@payloadcms/ui";
import { reduceFieldsToValues } from "payload/shared";
import { type RefObject, useEffect } from "react";

import { PLUGIN_NAME, RENDER_PATH } from "../lib/constants.js";
import { previewFrame, showRender, showSaved } from "../lib/previewFrame.js";

const DEBOUNCE_MS = 400;

// The frame cannot post the form back itself: its origin is opaque, so its requests carry no
// session. The admin asks for the render and shows it in the sandboxed frame.
export const useUnsavedRender = (enabled: boolean, scrollY: RefObject<number>) => {
  const { config } = useConfig();
  const { id, collectionSlug } = useDocumentInfo();
  const [fields] = useAllFormFields();
  const modified = useFormModified();

  useEffect(() => {
    const frame = previewFrame();
    if (!(enabled && frame && id && collectionSlug)) {
      return;
    }
    if (!modified) {
      showSaved(frame);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const response = await fetch(`${config.routes.api}/${PLUGIN_NAME}${RENDER_PATH}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          collection: collectionSlug,
          id,
          data: reduceFieldsToValues(fields, true),
          scrollY: scrollY.current,
        }),
        signal: controller.signal,
      }).catch(() => null);
      if (response?.ok) {
        showRender(frame, await response.text());
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [enabled, fields, modified, id, collectionSlug, config.routes.api, scrollY]);
};
