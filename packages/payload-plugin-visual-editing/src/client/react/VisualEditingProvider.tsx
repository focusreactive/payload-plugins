"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import type { BuildAdminEditUrl } from "../../shared/buildAdminEditUrl.js";
import type { AccentOptions } from "../accent.js";
import type { RichTextEditorLoader } from "../inlineEditing/richTextEditor.js";
import type {
  DocumentBadge,
  DocumentLabel,
  OwnerOptions,
  PageDocument,
} from "../documents/owners.js";
import type { OtherDocuments } from "../inlineEditing/pageFields.js";
import type { BuildImageUrl } from "../inlineEditing/shownImage.js";
import type { RenderSources } from "../instantPreview/unsavedRender/renderSources.js";
import type { Session } from "../session.js";
import type { VisualEditingMode } from "../visualEditingMode.js";

import { applyAccent } from "../accent.js";
import { listenToSaves } from "../saveEvents.js";
import {
  listenToRenderSources,
  RENDER_SOURCES_OF_THE_PAGE_ALONE,
} from "../instantPreview/unsavedRender/renderSources.js";
import {
  createPageStore,
  DETACHED_PAGE,
  payloadApiOf,
  sessionOf,
  toggledMode,
} from "../session.js";
import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect.js";

type VisualEditingContextType = Session &
  OwnerOptions & {
    setMode: (mode: VisualEditingMode) => void;
    toggleEnabled: () => void;
    onEdited?: () => void;
    richTextEditor?: RichTextEditorLoader;
    buildImageUrl?: BuildImageUrl;
    otherDocuments?: OtherDocuments;
    rowOperations?: boolean;
    openAddedRows?: boolean;
  };

const noop = (): void => undefined;

const NO_EDITOR = "The rich text editor of the page was taken away";

const VisualEditingContext = createContext<VisualEditingContextType>({
  ...sessionOf({}, DETACHED_PAGE),
  setMode: noop,
  toggleEnabled: noop,
});

const RenderSourcesContext = createContext<RenderSources>(RENDER_SOURCES_OF_THE_PAGE_ALONE);

const readDetachedPage = () => DETACHED_PAGE;

export function VisualEditingProvider({
  available = false,
  framedOnly = false,
  instantPreview = true,
  inlineEditing = false,
  buildAdminEditUrl,
  adminOrigin,
  adminBasePath,
  payloadApi: namedPayloadApi,
  accentColor,
  accentTextColor,
  onEdited,
  onSave,
  richTextEditor,
  buildImageUrl,
  otherDocuments,
  rowOperations,
  openAddedRows,
  documentBadge,
  documentLabel,
  document: pageDocument,
  children,
}: AccentOptions & {
  available?: boolean;
  framedOnly?: boolean;
  instantPreview?: boolean;
  inlineEditing?: boolean;
  buildAdminEditUrl?: BuildAdminEditUrl;
  adminOrigin?: string;
  adminBasePath?: string;
  payloadApi?: string;
  onEdited?: () => void;
  onSave?: () => void;
  richTextEditor?: RichTextEditorLoader;
  buildImageUrl?: BuildImageUrl;
  otherDocuments?: OtherDocuments;
  rowOperations?: boolean;
  openAddedRows?: boolean;
  documentBadge?: DocumentBadge;
  documentLabel?: DocumentLabel;
  document?: PageDocument;
  children: React.ReactNode;
}) {
  const [pageStore] = useState(createPageStore);
  const page = useSyncExternalStore(pageStore.subscribe, pageStore.read, readDetachedPage);

  useEffect(
    () => applyAccent(document, { accentColor, accentTextColor }),
    [accentColor, accentTextColor]
  );

  const latestOnEdited = useRef(onEdited);
  const latestOnSave = useRef(onSave);
  const hearsSaves = available && onSave !== undefined;
  const latestRichTextEditor = useRef(richTextEditor);
  const latestBuildImageUrl = useRef(buildImageUrl);
  const latestDocumentLabel = useRef(documentLabel);
  const hasDocumentLabel = documentLabel !== undefined;
  const pageDocumentKey = pageDocument && JSON.stringify(pageDocument);
  const hasBuildImageUrl = buildImageUrl !== undefined;
  const hasRichTextEditor = richTextEditor !== undefined;

  useIsomorphicLayoutEffect(() => {
    latestOnEdited.current = onEdited;
    latestOnSave.current = onSave;
    latestRichTextEditor.current = richTextEditor;
    latestBuildImageUrl.current = buildImageUrl;
    latestDocumentLabel.current = documentLabel;
  });

  const value = useMemo((): VisualEditingContextType => {
    const session = sessionOf(
      {
        adminBasePath,
        adminOrigin,
        available,
        buildAdminEditUrl,
        framedOnly,
        inlineEditing,
        instantPreview,
        payloadApi: namedPayloadApi,
      },
      page
    );
    return {
      ...session,
      buildImageUrl: hasBuildImageUrl
        ? (media, size) => latestBuildImageUrl.current?.(media, size)
        : undefined,
      document: pageDocumentKey ? (JSON.parse(pageDocumentKey) as PageDocument) : undefined,
      documentBadge,
      documentLabel: hasDocumentLabel
        ? (info) => latestDocumentLabel.current?.(info) ?? null
        : undefined,
      onEdited: () => latestOnEdited.current?.(),
      otherDocuments,
      richTextEditor: hasRichTextEditor
        ? () => latestRichTextEditor.current?.() ?? Promise.reject(new Error(NO_EDITOR))
        : undefined,
      rowOperations,
      openAddedRows,
      setMode: pageStore.setMode,
      toggleEnabled: () => pageStore.setMode(toggledMode(session.mode)),
    };
  }, [
    adminBasePath,
    adminOrigin,
    available,
    buildAdminEditUrl,
    framedOnly,
    inlineEditing,
    instantPreview,
    hasBuildImageUrl,
    hasRichTextEditor,
    documentBadge,
    hasDocumentLabel,
    namedPayloadApi,
    otherDocuments,
    pageDocumentKey,
    page,
    pageStore,
    rowOperations,
    openAddedRows,
  ]);

  const payloadApi = payloadApiOf({ adminOrigin, payloadApi: namedPayloadApi });
  const [renderSources, setRenderSources] = useState(RENDER_SOURCES_OF_THE_PAGE_ALONE);
  const latestAdminOrigin = useRef(value.adminOrigin);
  const { isInstantPreviewOn } = value;

  useIsomorphicLayoutEffect(() => {
    latestAdminOrigin.current = value.adminOrigin;
  });

  useIsomorphicLayoutEffect(() => pageStore.attach(window), [pageStore]);

  useIsomorphicLayoutEffect(() => {
    if (!available) return;
    return pageStore.hearItsFrame(window, () => latestAdminOrigin.current);
  }, [pageStore, available]);

  useEffect(() => {
    if (!hearsSaves) return;
    return listenToSaves(
      () => latestAdminOrigin.current,
      () => latestOnSave.current?.()
    );
  }, [hearsSaves]);

  useIsomorphicLayoutEffect(() => {
    if (!isInstantPreviewOn || !payloadApi) return;
    const listening = listenToRenderSources({
      adminOrigin: () => latestAdminOrigin.current,
      payloadApi,
    });
    setRenderSources(listening);
    return () => {
      listening.stop();
      setRenderSources(RENDER_SOURCES_OF_THE_PAGE_ALONE);
    };
  }, [isInstantPreviewOn, payloadApi]);

  return (
    <VisualEditingContext.Provider value={value}>
      <RenderSourcesContext.Provider value={renderSources}>
        {children}
      </RenderSourcesContext.Provider>
    </VisualEditingContext.Provider>
  );
}

export const useVisualEditing = () => useContext(VisualEditingContext);

export const useRenderSources = () => useContext(RenderSourcesContext);
