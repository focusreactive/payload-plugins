import { type Translate, translateEnglish } from "../translations/translate.js";
import type { VisualEditingMode } from "./visualEditingMode.js";
import type { BuildAdminEditUrl } from "../shared/buildAdminEditUrl.js";
import type { RichTextEditorLoader } from "./inlineEditing/richTextEditor.js";
import type { KeepsShape } from "./instantPreview/liveFields.js";
import type { OwnerOptions } from "./documents/owners.js";
import type { OtherDocuments } from "./inlineEditing/pageFields.js";
import type { BuildImageUrl } from "./inlineEditing/shownImage.js";
import type { RowEditing } from "./rows/rowEditing.js";

import { createEditTargets } from "./overlay/editTargets.js";
import type { RowRenderer } from "./rows/rowRenderer.js";
import type { PreviewUrlOf } from "./overlay/linkGuard.js";
import { keepLinksInThePreview } from "./overlay/linkGuard.js";
import { createFieldTracker } from "./overlay/fieldTracker.js";
import { cleanHeadOutside } from "./overlay/markerCleaner.js";
import { createInlineEditing } from "./inlineEditing/inlineEditing.js";
import { createInstantPreview } from "./instantPreview/instantPreview.js";
import { createRowEditing } from "./rows/rowEditing.js";
import { inTheLocaleOf } from "./rows/rowRenderer.js";

export type OverlayCtx = OwnerOptions & {
  buildAdminEditUrl: BuildAdminEditUrl;
  adminOrigin: string;
  adminBasePath: string;
  locale?: string;
  mode: VisualEditingMode;
  instantPreview?: boolean;
  inlineEditing?: boolean;
  payloadApi?: string;
  keepsRichTextShape?: KeepsShape;
  onEdited?: () => void;
  richTextEditor?: RichTextEditorLoader;
  buildImageUrl?: BuildImageUrl;
  otherDocuments?: OtherDocuments;
  rowOperations?: boolean;
  openAddedRows?: boolean;
  previewUrlOf?: PreviewUrlOf;
  rowRenderer?: RowRenderer | null;
  navigate?: (url: string) => void;
  t?: Translate;
};

export interface Overlay {
  applyMode(): void;
  dispose(): void;
}

const defaultNavigate = (url: string) => window.location.assign(url);

export function createOverlay(main: HTMLElement, getCtx: () => OverlayCtx): Overlay {
  const t: Translate = (key, vars) => (getCtx().t ?? translateEnglish)(key, vars);
  const cleanedHead = cleanHeadOutside(main);
  const tracker = createFieldTracker(main);
  const instantPreview = getCtx().instantPreview ? createInstantPreview(tracker, getCtx) : null;
  const inlineEditing = createInlineEditing(
    tracker,
    () => {
      const {
        adminBasePath,
        adminOrigin,
        buildAdminEditUrl,
        buildImageUrl,
        document,
        documentBadge,
        documentLabel,
        inlineEditing: isOn = false,
        locale,
        onEdited,
        otherDocuments,
        payloadApi = "",
        richTextEditor,
        rowOperations,
      } = getCtx();
      return {
        adminBasePath,
        adminOrigin,
        buildAdminEditUrl,
        buildImageUrl,
        document,
        documentBadge,
        documentLabel,
        inlineEditing: isOn,
        locale,
        onEdited,
        otherDocuments,
        payloadApi,
        richTextEditor,
        rowOperations,
        t,
      };
    },
    instantPreview
  );

  let appliedMode: VisualEditingMode | null = null;
  let removeEditTargets: (() => void) | null = null;
  let removeLinkGuard: (() => void) | null = null;
  let rowEditing: RowEditing | null = null;

  const editsRows = (): boolean => {
    const { inlineEditing: isOn = false, mode, rowOperations = true } = getCtx();
    return mode !== "off" && isOn && rowOperations;
  };

  const applyRowEditing = () => {
    if (!editsRows()) {
      rowEditing?.dispose();
      rowEditing = null;
      return;
    }
    rowEditing ??= createRowEditing(main, tracker, {
      operations: inlineEditing.rows,
      opensAddedRows: () => getCtx().openAddedRows ?? true,
      ownerOf: inlineEditing.ownerOf,
      placeStatus: inlineEditing.placeStatus,
      rowRenderer: inTheLocaleOf(getCtx().rowRenderer ?? null, () => getCtx().locale),
      showStatusAt: inlineEditing.showStatusAt,
      t,
    });
  };

  const applyMode = () => {
    const { mode } = getCtx();
    inlineEditing.sync();
    applyRowEditing();
    if (mode === appliedMode) return;
    appliedMode = mode;
    removeEditTargets?.();
    removeLinkGuard?.();
    removeLinkGuard =
      mode === "off" && getCtx().instantPreview
        ? keepLinksInThePreview(main, {
            navigate: (url) => (getCtx().navigate ?? defaultNavigate)(url),
            previewUrlOf: () => getCtx().previewUrlOf,
          })
        : null;
    removeEditTargets =
      mode === "off"
        ? null
        : createEditTargets(main, tracker, () => ({
            ...getCtx(),
            actionOf: inlineEditing.actionOf,
            editInPlace: inlineEditing.editInPlace,
            isReadOnly: inlineEditing.isReadOnly,
            markOf: inlineEditing.markOf,
            opensInANewTab: inlineEditing.opensInANewTab,
            marksChanged: inlineEditing.marksChanged,
            mode,
            onDocumentsAnswered: inlineEditing.onDocumentsAnswered,
            ownerOf: inlineEditing.ownerOf,
          }));
  };
  applyMode();

  return {
    applyMode,
    dispose() {
      rowEditing?.dispose();
      removeEditTargets?.();
      removeLinkGuard?.();
      inlineEditing.dispose();
      instantPreview?.stop();
      tracker.dispose();
      cleanedHead.dispose();
    },
  };
}
