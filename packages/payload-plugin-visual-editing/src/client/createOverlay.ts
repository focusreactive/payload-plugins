import type { VisualEditingMode } from "./visualEditingMode.js";
import type { BuildAdminEditUrl } from "../shared/buildAdminEditUrl.js";
import type { RichTextEditorLoader } from "./inlineEditing/richTextEditor.js";
import type { KeepsShape } from "./instantPreview/liveFields.js";
import type { OwnerOptions } from "./documents/owners.js";
import type { OtherDocuments } from "./inlineEditing/pageFields.js";
import type { BuildImageUrl } from "./inlineEditing/shownImage.js";
import type { RowEditing } from "./rows/rowEditing.js";

import { createEditTargets } from "./overlay/editTargets.js";
import { createFieldTracker } from "./overlay/fieldTracker.js";
import { cleanHeadOutside } from "./overlay/markerCleaner.js";
import { createInlineEditing } from "./inlineEditing/inlineEditing.js";
import { createInstantPreview } from "./instantPreview/instantPreview.js";
import { createRowEditing } from "./rows/rowEditing.js";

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
};

export interface Overlay {
  applyMode(): void;
  dispose(): void;
}

export function createOverlay(main: HTMLElement, getCtx: () => OverlayCtx): Overlay {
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
      };
    },
    instantPreview
  );

  let appliedMode: VisualEditingMode = "off";
  let removeEditTargets: (() => void) | null = null;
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
      showStatusAt: inlineEditing.showStatusAt,
    });
  };

  const applyMode = () => {
    const { mode } = getCtx();
    inlineEditing.sync();
    applyRowEditing();
    if (mode === appliedMode) return;
    appliedMode = mode;
    removeEditTargets?.();
    removeEditTargets =
      mode === "off"
        ? null
        : createEditTargets(main, tracker, () => ({
            ...getCtx(),
            actionOf: inlineEditing.actionOf,
            editInPlace: inlineEditing.editInPlace,
            mode,
            ownerOf: inlineEditing.ownerOf,
          }));
  };
  applyMode();

  return {
    applyMode,
    dispose() {
      rowEditing?.dispose();
      removeEditTargets?.();
      inlineEditing.dispose();
      instantPreview?.stop();
      tracker.dispose();
      cleanedHead.dispose();
    },
  };
}
