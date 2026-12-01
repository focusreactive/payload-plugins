import type { VisualEditingMode } from "./visualEditingMode.js";
import type { BuildAdminEditUrl } from "../shared/buildAdminEditUrl.js";
import type { RichTextEditorLoader } from "./inlineEditing/richTextEditor.js";
import type { KeepsShape } from "./instantPreview/liveFields.js";
import type { OwnerOptions } from "./documents/owners.js";
import type { GlobalsEditing, OtherDocuments } from "./inlineEditing/pageFields.js";
import type { BuildImageUrl } from "./inlineEditing/shownImage.js";

import { createEditTargets } from "./overlay/editTargets.js";
import { createFieldTracker } from "./overlay/fieldTracker.js";
import { cleanHeadOutside } from "./overlay/markerCleaner.js";
import { createInlineEditing } from "./inlineEditing/inlineEditing.js";
import { createInstantPreview } from "./instantPreview/instantPreview.js";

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
  globals?: GlobalsEditing;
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
        globals,
        inlineEditing: isOn = false,
        locale,
        onEdited,
        otherDocuments,
        payloadApi = "",
        richTextEditor,
      } = getCtx();
      return {
        adminBasePath,
        adminOrigin,
        buildAdminEditUrl,
        buildImageUrl,
        document,
        documentBadge,
        documentLabel,
        globals,
        inlineEditing: isOn,
        locale,
        onEdited,
        otherDocuments,
        payloadApi,
        richTextEditor,
      };
    },
    instantPreview
  );

  let appliedMode: VisualEditingMode = "off";
  let removeEditTargets: (() => void) | null = null;

  const applyMode = () => {
    const { mode } = getCtx();
    inlineEditing.sync();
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
            markOf: inlineEditing.markOf,
            marksChanged: inlineEditing.marksChanged,
            mode,
            ownerOf: inlineEditing.ownerOf,
          }));
  };
  applyMode();

  return {
    applyMode,
    dispose() {
      removeEditTargets?.();
      inlineEditing.dispose();
      instantPreview?.stop();
      tracker.dispose();
      cleanedHead.dispose();
    },
  };
}
