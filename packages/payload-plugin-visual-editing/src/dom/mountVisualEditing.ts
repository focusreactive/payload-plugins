import type { AccentOptions } from "../client/accent.js";
import type { RichTextEditorLoader } from "../client/inlineEditing/richTextEditor.js";
import type { OwnerOptions } from "../client/documents/owners.js";
import type { OtherDocuments } from "../client/inlineEditing/pageFields.js";
import type { BuildImageUrl } from "../client/inlineEditing/shownImage.js";
import type { PreviewUrlOf } from "../client/overlay/linkGuard.js";
import type { RenderRow } from "../client/rows/rowRenderer.js";
import type { OverlayScope } from "../client/overlayScope.js";
import type { SessionOptions } from "../client/session.js";
import type { RenderRichTextHtml, RenderRichTextValue } from "./liveRichTextElements.js";

import { applyAccent } from "../client/accent.js";
import { hearFocusedBlock } from "../client/focusBlock.js";
import { hearNothing } from "../client/frameSettings.js";
import { listenToRenderSources } from "../client/instantPreview/unsavedRender/renderSources.js";
import { savedShapesWithin } from "../client/overlayScope.js";
import { createRowRenderer } from "../client/rows/rowRenderer.js";
import { listenToSaves } from "../client/saveEvents.js";
import { createPageStore, payloadApiOf, sessionOf } from "../client/session.js";
import { startSessionOverlay, startSessionToggle } from "../client/sessionOverlay.js";
import { startLiveRichTextElements } from "./liveRichTextElements.js";

const showRowHtml = (into: HTMLElement, html: string, shown: () => void) => {
  // security-allow raw-html: the markup the site's own row renderer produced for a row the editor is adding
  into.innerHTML = html;
  shown();
  return () => into.replaceChildren();
};

export type MountVisualEditingOptions = SessionOptions &
  AccentOptions &
  OwnerOptions & {
    root?: HTMLElement;
    locale?: string;
    toggle?: boolean;
    renderRichText?: RenderRichTextHtml;
    payloadApi?: string;
    renderRichTextValue?: RenderRichTextValue;
    optimistic?: boolean;
    onSave?: () => void;
    onEdited?: () => void;
    richTextEditor?: RichTextEditorLoader;
    buildImageUrl?: BuildImageUrl;
    otherDocuments?: OtherDocuments;
    rowOperations?: boolean;
    openAddedRows?: boolean;
    renderRowHtml?: RenderRow<string>;
    previewUrlOf?: PreviewUrlOf;
  };

export interface VisualEditing {
  destroy(): void;
}

interface RunWhile {
  sync(): void;
  stop(): void;
}

function runWhile(shouldRun: () => boolean, start: () => () => void): RunWhile {
  let stopRunning: (() => void) | null = null;
  const stop = () => {
    stopRunning?.();
    stopRunning = null;
  };
  return {
    sync() {
      const runs = shouldRun();
      if (runs && !stopRunning) stopRunning = start();
      if (!runs) stop();
    },
    stop,
  };
}

export function mountVisualEditing({
  root = document.body,
  locale,
  toggle: showsToggle = true,
  renderRichText,
  payloadApi: namedPayloadApi,
  renderRichTextValue,
  optimistic = true,
  onSave,
  onEdited,
  richTextEditor,
  buildImageUrl,
  otherDocuments,
  rowOperations,
  openAddedRows,
  renderRowHtml,
  previewUrlOf,
  documentBadge,
  documentLabel,
  document: pageDocument,
  accentColor,
  accentTextColor,
  adminAccentColor,
  globalAccentColor,
  ...sessionOptions
}: MountVisualEditingOptions = {}): VisualEditing {
  const removeAccent = applyAccent(document, {
    accentColor,
    accentTextColor,
    adminAccentColor,
    globalAccentColor,
  });
  const payloadApi = payloadApiOf({
    adminOrigin: sessionOptions.adminOrigin,
    payloadApi: namedPayloadApi,
  });
  const pageStore = createPageStore();
  const session = () =>
    sessionOf(
      { available: true, ...sessionOptions, payloadApi: namedPayloadApi },
      pageStore.read()
    );
  const adminOrigin = () => session().adminOrigin;
  pageStore.attach(window);
  const stopHearingTheFrame = session().isDraft
    ? pageStore.hearItsFrame(window, adminOrigin)
    : hearNothing;
  const stopFollowingTheForm = session().isDraft
    ? hearFocusedBlock(window, adminOrigin, () => session().mode)
    : hearNothing;
  const scope: OverlayScope = { locale, savedShapes: savedShapesWithin(null) };

  const instantPreview = runWhile(
    () => session().isInstantPreviewOn,
    () => {
      const renderSources = listenToRenderSources({
        adminOrigin,
        payloadApi,
        rendersOnThePage: optimistic,
      });
      const stopLiveRichTexts = startLiveRichTextElements(root, scope, adminOrigin, renderSources, {
        render: renderRichText ?? renderSources.htmlOfPayload,
        renderValue: renderRichTextValue,
      });
      return () => {
        stopLiveRichTexts();
        renderSources.stop();
      };
    }
  );
  const saves = runWhile(
    () => Boolean(onSave) && session().available,
    () => listenToSaves(adminOrigin, () => onSave?.())
  );

  const pageEditing = {
    buildImageUrl,
    document: pageDocument,
    documentBadge,
    documentLabel,
    onEdited,
    otherDocuments,
    previewUrlOf,
    richTextEditor,
    rowOperations,
    openAddedRows,
    rowRenderer: renderRowHtml ? createRowRenderer(renderRowHtml, showRowHtml) : null,
  };
  const overlay = startSessionOverlay(
    root,
    () => scope,
    session,
    () => pageEditing
  );
  const toggle = showsToggle ? startSessionToggle(document, session, pageStore.setMode) : null;
  const followSession = () => {
    instantPreview.sync();
    saves.sync();
    overlay.sync();
    toggle?.sync();
  };

  const stopFollowing = pageStore.subscribe(followSession);
  instantPreview.sync();
  saves.sync();

  return {
    destroy() {
      removeAccent();
      stopFollowing();
      stopHearingTheFrame();
      stopFollowingTheForm();
      saves.stop();
      instantPreview.stop();
      overlay.dispose();
      toggle?.dispose();
    },
  };
}
