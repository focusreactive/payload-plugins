import { VisualEditingOverlay } from "./react/VisualEditingOverlay.js";
import { VisualEditingProvider } from "./react/VisualEditingProvider.js";
import { VisualEditingToggle } from "./react/VisualEditingToggle.js";

export {
  type BuildAdminEditUrl,
  type BuildAdminEditUrlArgs,
  defaultBuildAdminEditUrl,
} from "../shared/buildAdminEditUrl.js";
export { LiveRichText, type LiveRichTextProps } from "./react/LiveRichText.js";
export type {
  LiveRichTextAction,
  LiveRichTextRender,
  LiveRichTextRenderValue,
} from "./react/useUnsavedRender.js";
export { type LiveRichTextIdentity, liveRichTextOf } from "./instantPreview/liveRichTextOf.js";
export type {
  LiveRichTextField,
  LiveRichTextRequest,
  VePickedMedia as PickedMedia,
} from "../shared/protocol.js";
export type { BuildImageUrl, ImageSize } from "./inlineEditing/shownImage.js";
export type { DocumentBadge, DocumentLabel, PageDocument } from "./documents/owners.js";
export type { OtherDocuments } from "./inlineEditing/pageFields.js";
export type { PreviewUrlOf } from "./overlay/linkGuard.js";
export type { VeDocumentInfo as DocumentInfo } from "../shared/protocol.js";
export { useVisualEditing } from "./react/VisualEditingProvider.js";
export { withVisualEditingPath } from "./withVisualEditingPath.js";
export {
  type VisualEditingFieldOptions,
  visualEditingField,
  visualEditingImage,
} from "./visualEditingField.js";
export {
  type VisualEditingRowOptions,
  type VisualEditingRowsOptions,
  visualEditingRow,
  visualEditingRows,
} from "./visualEditingRow.js";

export const VisualEditing = {
  Provider: VisualEditingProvider,
  Overlay: VisualEditingOverlay,
  Toggle: VisualEditingToggle,
};
