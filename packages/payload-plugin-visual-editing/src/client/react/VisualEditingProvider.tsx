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

import type { PreviewUrlOf } from "../overlay/linkGuard.js";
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
import type { RenderRow, RowRenderer } from "../rows/rowRenderer.js";
import type { Messages } from "../../translations/translate.js";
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
import { hearFocusedBlock } from "../focusBlock.js";
import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect.js";
import { useRenderedRows } from "./useRenderedRows.js";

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
    previewUrlOf?: PreviewUrlOf;
    rowRenderer?: RowRenderer | null;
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
  language,
  messages,
  accentColor,
  accentTextColor,
  adminAccentColor,
  globalAccentColor,
  onEdited,
  onSave,
  richTextEditor,
  buildImageUrl,
  otherDocuments,
  rowOperations,
  openAddedRows,
  renderRow,
  previewUrlOf,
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
  language?: string;
  messages?: Messages;
  onEdited?: () => void;
  onSave?: () => void;
  richTextEditor?: RichTextEditorLoader;
  buildImageUrl?: BuildImageUrl;
  otherDocuments?: OtherDocuments;
  rowOperations?: boolean;
  openAddedRows?: boolean;
  renderRow?: RenderRow<React.ReactNode>;
  previewUrlOf?: PreviewUrlOf;
  documentBadge?: DocumentBadge;
  documentLabel?: DocumentLabel;
  document?: PageDocument;
  children: React.ReactNode;
}) {
  const [pageStore] = useState(createPageStore);
  const { portals, rowRenderer } = useRenderedRows(renderRow);
  const page = useSyncExternalStore(pageStore.subscribe, pageStore.read, readDetachedPage);

  useEffect(
    () =>
      applyAccent(document, { accentColor, accentTextColor, adminAccentColor, globalAccentColor }),
    [accentColor, accentTextColor, adminAccentColor, globalAccentColor]
  );

  const latestOnEdited = useRef(onEdited);
  const latestOnSave = useRef(onSave);
  const hearsSaves = available && onSave !== undefined;
  const latestRichTextEditor = useRef(richTextEditor);
  const latestBuildImageUrl = useRef(buildImageUrl);
  const latestDocumentLabel = useRef(documentLabel);
  const latestPreviewUrlOf = useRef(previewUrlOf);
  const hasPreviewUrlOf = previewUrlOf !== undefined;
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
    latestPreviewUrlOf.current = previewUrlOf;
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
        language,
        messages,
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
      previewUrlOf: hasPreviewUrlOf ? (url) => latestPreviewUrlOf.current?.(url) : undefined,
      richTextEditor: hasRichTextEditor
        ? () => latestRichTextEditor.current?.() ?? Promise.reject(new Error(NO_EDITOR))
        : undefined,
      rowOperations,
      openAddedRows,
      rowRenderer,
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
    language,
    messages,
    otherDocuments,
    hasPreviewUrlOf,
    pageDocumentKey,
    page,
    pageStore,
    rowOperations,
    openAddedRows,
    rowRenderer,
  ]);

  const payloadApi = payloadApiOf({ adminOrigin, payloadApi: namedPayloadApi });
  const [renderSources, setRenderSources] = useState(RENDER_SOURCES_OF_THE_PAGE_ALONE);
  const latestAdminOrigin = useRef(value.adminOrigin);
  const { isInstantPreviewOn } = value;

  const latestMode = useRef(value.mode);

  useIsomorphicLayoutEffect(() => {
    latestAdminOrigin.current = value.adminOrigin;
    latestMode.current = value.mode;
  });

  useEffect(() => {
    if (!available) return;
    return hearFocusedBlock(
      window,
      () => latestAdminOrigin.current,
      () => latestMode.current
    );
  }, [available]);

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
        {portals}
      </RenderSourcesContext.Provider>
    </VisualEditingContext.Provider>
  );
}

export const useVisualEditing = () => useContext(VisualEditingContext);

export const useRenderSources = () => useContext(RenderSourcesContext);
