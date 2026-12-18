import { VisualEditingOverlay } from "./react/VisualEditingOverlay";
import { VisualEditingProvider } from "./react/VisualEditingProvider";
import { VisualEditingToggle } from "./react/VisualEditingToggle";

export {
  type BuildAdminEditUrl,
  type BuildAdminEditUrlArgs,
  defaultBuildAdminEditUrl,
} from "../shared/buildAdminEditUrl";
export { LiveRichText, type LiveRichTextProps } from "./react/LiveRichText";
export type {
  LiveRichTextAction,
  LiveRichTextRender,
  LiveRichTextRenderValue,
} from "./react/useUnsavedRender";
export { type LiveRichTextIdentity, liveRichTextOf } from "./instantPreview/liveRichTextOf";
export type {
  LiveRichTextField,
  LiveRichTextRequest,
  VePickedMedia as PickedMedia,
} from "../shared/protocol";
export type { BuildImageUrl, ImageSize } from "./inlineEditing/shownImage";
export type { DocumentBadge, DocumentLabel, PageDocument } from "./documents/owners";
export type { OtherDocuments } from "./inlineEditing/pageFields";
export type { PreviewUrlOf } from "./overlay/linkGuard";
export type { VeDocumentInfo as DocumentInfo } from "../shared/protocol";
export { useVisualEditing } from "./react/VisualEditingProvider";
export { withVisualEditingPath } from "./withVisualEditingPath";
export {
  type VisualEditingFieldOptions,
  visualEditingField,
  visualEditingImage,
} from "./visualEditingField";
export {
  type VisualEditingRowOptions,
  type VisualEditingRowsOptions,
  visualEditingRow,
  visualEditingRows,
} from "./visualEditingRow";

export const VisualEditing = {
  Provider: VisualEditingProvider,
  Overlay: VisualEditingOverlay,
  Toggle: VisualEditingToggle,
};
