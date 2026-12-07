"use client";

import type { DocumentEvent } from "payload";

import { useConfig, useDocumentEvents, useDocumentInfo, useLocale } from "@payloadcms/ui";
import { useContext, useEffect, useRef } from "react";

import type { VeDocument, VeDocumentSavedMessage } from "../shared/protocol.js";

import { isPlainObject } from "../shared/plainObject.js";
import { VE_DOCUMENT_SAVED_TYPE } from "../shared/protocol.js";
import { collectionDocumentOf, documentAddressOf } from "../shared/veDocument.js";
import { usePreviewWindow } from "./instantPreview/usePreviewWindow.js";
import { PreviewPagesContext } from "./previewPages.js";
import { savesToldByTheForm } from "./savesToldByTheForm.js";
import { reportWrittenDocument, writtenDocumentOf } from "./writtenDocuments.js";

type SavedEvent = Pick<DocumentEvent, "entitySlug" | "id">;

const addressOfSaved = ({ entitySlug, id }: SavedEvent): string => `${entitySlug}:${id ?? ""}`;

const savedAtOf = (data: unknown): string | undefined =>
  isPlainObject(data) && typeof data.updatedAt === "string" ? data.updatedAt : undefined;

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
  const apiUrl = `${config.serverURL}${config.routes.api}`;
  const { collections, globals } = config;
  const { code: locale } = useLocale();
  const announcePreviewPage = useContext(PreviewPagesContext);
  const reportedUpdate = useRef(mostRecentUpdate);
  const { id, collectionSlug, data, globalSlug } = useDocumentInfo();
  const savedAt = savedAtOf(data);
  const reportedSavedAt = useRef(savedAt);
  const savesReportedEarly = useRef(new Map<string, string>());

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
    if (savedAt === reportedSavedAt.current) return;
    reportedSavedAt.current = savedAt;
    if (savedAt === undefined) return;
    const saved = collectionSlug
      ? id !== undefined && id !== null && { entitySlug: collectionSlug, id }
      : globalSlug && { entitySlug: globalSlug };
    if (!saved) return;
    savesReportedEarly.current.set(addressOfSaved(saved), savedAt);
    if (savesToldByTheForm.takeOne(documentAddressOf(savedDocumentOf(saved)))) return;
    post([savedMessageOf(saved, locale)]);
  }, [collectionSlug, globalSlug, id, locale, post, savedAt]);

  useEffect(() => {
    if (mostRecentUpdate === reportedUpdate.current) return;
    reportedUpdate.current = mostRecentUpdate;
    if (!mostRecentUpdate) return;
    const address = addressOfSaved(mostRecentUpdate);
    const isReportedEarly = savesReportedEarly.current.get(address) === mostRecentUpdate.updatedAt;
    savesReportedEarly.current.delete(address);
    if (isReportedEarly) return;
    post([savedMessageOf(mostRecentUpdate, locale)]);
  }, [locale, mostRecentUpdate, post]);

  return null;
}
