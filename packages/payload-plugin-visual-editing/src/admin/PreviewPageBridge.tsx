"use client";

import type { DocumentEvent } from "payload";

import { useConfig, useDocumentEvents, useLocale } from "@payloadcms/ui";
import { useContext, useEffect, useRef } from "react";

import type { VeDocument, VeDocumentSavedMessage } from "../shared/protocol.js";

import { VE_DOCUMENT_SAVED_TYPE } from "../shared/protocol.js";
import { collectionDocumentOf } from "../shared/veDocument.js";
import { usePreviewWindow } from "./instantPreview/usePreviewWindow.js";
import { PreviewPagesContext } from "./previewPages.js";
import { reportWrittenDocument, writtenDocumentOf } from "./writtenDocuments.js";

const savedDocumentOf = ({ entitySlug, id }: DocumentEvent): VeDocument =>
  id === undefined || id === null
    ? { collectionSlug: entitySlug, kind: "global" }
    : collectionDocumentOf(entitySlug, id);

const savedMessageOf = (
  saved: DocumentEvent,
  locale: string | undefined
): VeDocumentSavedMessage => ({
  ...savedDocumentOf(saved),
  ...(locale && { locale }),
  type: VE_DOCUMENT_SAVED_TYPE,
});

export function PreviewPageBridge() {
  const { getWindow, hear, origin, post } = usePreviewWindow();
  const { mostRecentUpdate, reportUpdate } = useDocumentEvents();
  const { config } = useConfig();
  const apiUrl = `${config.serverURL}${config.routes.api}`;
  const { collections, globals } = config;
  const { code: locale } = useLocale();
  const announcePreviewPage = useContext(PreviewPagesContext);
  const reportedUpdate = useRef(mostRecentUpdate);

  useEffect(() => {
    if (!origin) return;
    return announcePreviewPage({ getWindow, origin });
  }, [announcePreviewPage, getWindow, origin]);

  useEffect(
    () =>
      hear((message) => {
        const known = {
          collections: collections.map(({ slug }) => slug),
          globals: globals.map(({ slug }) => slug),
        };
        const written = writtenDocumentOf(message, known);
        if (written) void reportWrittenDocument(apiUrl, written, reportUpdate);
      }),
    [apiUrl, collections, globals, hear, reportUpdate]
  );

  useEffect(() => {
    if (mostRecentUpdate === reportedUpdate.current) return;
    reportedUpdate.current = mostRecentUpdate;
    if (mostRecentUpdate) post([savedMessageOf(mostRecentUpdate, locale)]);
  }, [locale, mostRecentUpdate, post]);

  return null;
}
