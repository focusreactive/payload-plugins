"use client";

import type { DocumentEvent } from "payload";

import { useConfig, useDocumentEvents, useDocumentInfo, useLocale } from "@payloadcms/ui";
import { useCallback, useContext, useEffect, useRef } from "react";

import type { VeDocument, VeDocumentSavedMessage } from "../shared/protocol.js";

import { VE_DOCUMENT_SAVED_TYPE } from "../shared/protocol.js";
import { collectionDocumentOf, documentAddressOf } from "../shared/veDocument.js";
import { usePreviewWindow } from "./instantPreview/usePreviewWindow.js";
import { PreviewPagesContext } from "./previewPages.js";
import { reportedSaves, savedAtOf } from "./reportedSaves.js";
import { useAdminApiUrl } from "./useAdminApiUrl.js";
import { reportWrittenDocument, writtenDocumentOf } from "./writtenDocuments.js";

type SavedEvent = Pick<DocumentEvent, "entitySlug" | "id">;

type StoredVersion = { address: string; savedAt: string };

const savedDocumentOf = ({ entitySlug, id }: SavedEvent): VeDocument =>
  id === undefined || id === null
    ? { collectionSlug: entitySlug, kind: "global" }
    : collectionDocumentOf(entitySlug, id);

const savedMessageOf = (saved: SavedEvent, locale: string | undefined): VeDocumentSavedMessage => ({
  ...savedDocumentOf(saved),
  ...(locale && { locale }),
  type: VE_DOCUMENT_SAVED_TYPE,
});

export function PreviewPageBridge() {
  const { getWindow, hear, origin, post } = usePreviewWindow();
  const { mostRecentUpdate, reportUpdate } = useDocumentEvents();
  const { config } = useConfig();
  const apiUrl = useAdminApiUrl();
  const { collections, globals } = config;
  const { code: locale } = useLocale();
  const announcePreviewPage = useContext(PreviewPagesContext);
  const reportedUpdate = useRef(mostRecentUpdate);
  const { id, collectionSlug, data, globalSlug } = useDocumentInfo();
  const savedAt = savedAtOf(data);
  const storedVersion = useRef<StoredVersion | null>(null);

  const reportOnce = useCallback(
    (saved: SavedEvent, savedAtOfTheSave: string) => {
      const document = savedDocumentOf(saved);
      if (reportedSaves.isReported(document, savedAtOfTheSave)) return;
      if (post([savedMessageOf(saved, locale)])) reportedSaves.remember(document, savedAtOfTheSave);
    },
    [locale, post]
  );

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
    const saved = collectionSlug
      ? id !== undefined && id !== null && { entitySlug: collectionSlug, id }
      : globalSlug && { entitySlug: globalSlug };
    if (!saved || savedAt === undefined) return;
    const document = savedDocumentOf(saved);
    const address = documentAddressOf(document);
    const before = storedVersion.current;
    storedVersion.current = { address, savedAt };
    if (before?.address !== address) reportedSaves.remember(document, savedAt);
    else if (before.savedAt !== savedAt) reportOnce(saved, savedAt);
  }, [collectionSlug, globalSlug, id, reportOnce, savedAt]);

  useEffect(() => {
    if (mostRecentUpdate === reportedUpdate.current) return;
    reportedUpdate.current = mostRecentUpdate;
    if (mostRecentUpdate) reportOnce(mostRecentUpdate, mostRecentUpdate.updatedAt);
  }, [mostRecentUpdate, reportOnce]);

  return null;
}
