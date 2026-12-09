import type { InterfaceTranslations } from "../translations/translate.js";
import type { SaveRefusal } from "./fieldEdit.js";

export const DATA_VE_PATH_ATTR = "data-ve-path";
export const DATA_VE_DOC_ID_ATTR = "data-ve-doc-id";
export const DATA_VE_COLLECTION_ATTR = "data-ve-collection";
export const DATA_VE_KIND_ATTR = "data-ve-kind";
export const DATA_VE_LOCALE_ATTR = "data-ve-locale";
export const DATA_VE_KEY_ATTR = "data-ve-key";
export const DATA_VE_VALUE_ID_ATTR = "data-ve-value-id";
export const DATA_VE_OPENS_ATTR = "data-ve-opens";
export const VE_OPENS_IN_ADMIN = "admin";

export const DATA_VE_ROW_ATTR = "data-ve-row";
export const DATA_VE_ROW_PATH_ATTR = "data-ve-row-path";
export const DATA_VE_ROW_DOC_ID_ATTR = "data-ve-row-doc-id";
export const DATA_VE_ROW_COLLECTION_ATTR = "data-ve-row-collection";
export const DATA_VE_ROW_KIND_ATTR = "data-ve-row-kind";
export const DATA_VE_ROW_LOCALE_ATTR = "data-ve-row-locale";
export const DATA_VE_ROW_HIDDEN_ATTR = "data-ve-row-hidden";
export const DATA_VE_ROW_KEY_ATTR = "data-ve-row-key";
export const DATA_VE_ROW_ACTIVE_ATTR = "data-ve-row-active";

export const DATA_VE_ROWS_ATTR = "data-ve-rows";
export const DATA_VE_ROWS_KEY_ATTR = "data-ve-rows-key";
export const DATA_VE_ROWS_DOC_ID_ATTR = "data-ve-rows-doc-id";
export const DATA_VE_ROWS_COLLECTION_ATTR = "data-ve-rows-collection";
export const DATA_VE_ROWS_KIND_ATTR = "data-ve-rows-kind";
export const DATA_VE_ROWS_LOCALE_ATTR = "data-ve-rows-locale";

export const VE_ROW_ATTRS: readonly string[] = [
  DATA_VE_ROW_ATTR,
  DATA_VE_ROW_PATH_ATTR,
  DATA_VE_ROW_DOC_ID_ATTR,
  DATA_VE_ROW_COLLECTION_ATTR,
  DATA_VE_ROW_KIND_ATTR,
  DATA_VE_ROW_LOCALE_ATTR,
  DATA_VE_ROW_HIDDEN_ATTR,
  DATA_VE_ROW_KEY_ATTR,
];

export const VE_IDENTITY_ATTRS: readonly string[] = [
  DATA_VE_PATH_ATTR,
  DATA_VE_DOC_ID_ATTR,
  DATA_VE_COLLECTION_ATTR,
  DATA_VE_KIND_ATTR,
  DATA_VE_LOCALE_ATTR,
  DATA_VE_KEY_ATTR,
];

export const VE_FOCUS_PARAM = "veFocus";

export const VE_FOCUS_KEY_PARAM = "veKey";

export type DocKind = "collection" | "global";

export const VE_READ_HEADER = "x-visual-editing";

export const VE_PREVIEW_GRANT_PATH = "/visual-editing/preview-grant";

export const VE_UNSAVED_RICH_TEXT_PATH = "/visual-editing/unsaved-rich-text";

export const VE_PREVIEW_GRANT_TYPE = "ve:preview-grant";

export type VePreviewGrantMessage = {
  type: typeof VE_PREVIEW_GRANT_TYPE;
  grant: string;
  expiresAt: number;
};

export const VE_PREVIEW_GRANT_REQUEST_TYPE = "ve:preview-grant-request";

export type VePreviewGrantRequestMessage = {
  type: typeof VE_PREVIEW_GRANT_REQUEST_TYPE;
  pageId: string;
};

export const VE_MESSAGE_TYPE = "ve:open-field";

export type VeOpenFieldMessage = {
  type: typeof VE_MESSAGE_TYPE;
  path: string;
  key?: string;
  docId?: string;
  collectionSlug: string;
  kind: DocKind;
  locale?: string;
  focus?: false;
};

export const DATA_VE_LIVE_RICH_TEXT_ATTR = "data-ve-live-rich-text";

export const DATA_VE_LIVE_ATTR = "data-ve-live";
export const VE_LIVE_OFF = "off";

export type VeDocument = {
  collectionSlug: string;
  kind: DocKind;
  docId?: string;
};

export type VeLiveDocument = VeDocument & {
  locale?: string;
};

export type VeRenderedFields = VeDocument & {
  keys: string[];
};

export const VE_FIELDS_RENDERED_TYPE = "ve:fields-rendered";

export const VE_RICH_TEXT_RENDERED_TYPE = "ve:rich-text-rendered";

export type VeRenderedType = typeof VE_FIELDS_RENDERED_TYPE | typeof VE_RICH_TEXT_RENDERED_TYPE;

export type VeRenderedMessage<Type extends VeRenderedType> = {
  type: Type;
  pageId: string;
  locale?: string;
  rendered: VeRenderedFields[];
};

export const DATA_VISUAL_EDITING_ATTR = "data-visual-editing";

export const LIVE_PREVIEW_FRAME_ID = "live-preview-iframe";

export const DATA_VISUAL_EDITING_ADMIN_ATTR = "data-visual-editing-admin";

export const OPAQUE_ORIGIN = "null";

export type FrameVisualEditing = "off" | "on";

export const VE_FRAME_HELLO_TYPE = "ve:frame-hello";

export type VeFrameHelloMessage = {
  type: typeof VE_FRAME_HELLO_TYPE;
};

export const VE_FRAME_SETTINGS_TYPE = "ve:frame-settings";

export type VeFrameSettingsMessage = {
  i18n?: InterfaceTranslations;
  type: typeof VE_FRAME_SETTINGS_TYPE;
  visualEditing: FrameVisualEditing;
};

export const VE_ANNOUNCE_REQUEST_TYPE = "ve:announce-request";

export type VeAnnounceRequestMessage = {
  type: typeof VE_ANNOUNCE_REQUEST_TYPE;
};

export const VE_FOCUS_BLOCK_TYPE = "ve:focus-block";

export type VeFocusBlockMessage = VeEditedField & {
  type: typeof VE_FOCUS_BLOCK_TYPE;
  scope?: "field" | "row";
};

export const VE_DOCUMENT_SAVED_TYPE = "ve:document-saved";

export type VeDocumentSavedMessage = Partial<VeLiveDocument> & {
  type: typeof VE_DOCUMENT_SAVED_TYPE;
};

export const VE_DOCUMENT_NOT_SAVED_TYPE = "ve:document-not-saved";

export type VeDocumentNotSavedMessage = VeLiveDocument & {
  type: typeof VE_DOCUMENT_NOT_SAVED_TYPE;
};

export const VE_FIELD_SNAPSHOT_TYPE = "ve:field-snapshot";

export type VeFieldSnapshotEntry = {
  key: string;
  saved: string;
  value: string;
};

export type VeFieldSnapshotMessage = VeLiveDocument & {
  type: typeof VE_FIELD_SNAPSHOT_TYPE;
  fields: VeFieldSnapshotEntry[];
};

export const VE_FIELD_PATCH_TYPE = "ve:field-patch";

export type VeFieldPatch = {
  key: string;
  value: string;
};

export type VeFieldPatchMessage = VeLiveDocument & {
  type: typeof VE_FIELD_PATCH_TYPE;
  patches: VeFieldPatch[];
};

export const VE_FIELD_EDIT_PATH = "/visual-editing/field-edit";

export const VE_FIELD_EDIT_TYPE = "ve:field-edit";

export type VeEditedField = VeLiveDocument & {
  key: string;
};

export type VeFieldEdit = VeEditedField & {
  value: string;
  base?: string;
  sentBefore?: string;
};

export type VeFieldEditMessage = VeFieldEdit & {
  type: typeof VE_FIELD_EDIT_TYPE;
};

export const VE_FIELD_EDIT_REFUSED_TYPE = "ve:field-edit-refused";

export type VeFieldEditRefusedMessage = VeEditedField & {
  type: typeof VE_FIELD_EDIT_REFUSED_TYPE;
  reason: SaveRefusal;
};

export const VE_MEDIA_OPTIONS_PATH = "/visual-editing/media-options";

export type VeMediaOptionsRequest = VeEditedField & {
  search: string;
  page: number;
};

export type VeShownMedia = {
  url: string;
  width?: number;
  height?: number;
};

export type VePickedMedia = VeShownMedia & {
  id?: number | string;
  filename?: string;
  alt?: string;
};

export type VeMediaOption = VeShownMedia & {
  id: number | string;
  filename: string;
  thumbnailUrl: string;
  alt?: string;
};

export type VeMediaOptions = {
  collection: string | null;
  descriptionField: string | null;
  documents: VeMediaOption[];
  hasNextPage: boolean;
};

export const VE_PICK_MEDIA_TYPE = "ve:pick-media";

export type VePickMediaMessage = VeEditedField & {
  type: typeof VE_PICK_MEDIA_TYPE;
  mediaId?: number | string;
};

export const VE_MEDIA_PICK_CANCELLED_TYPE = "ve:media-pick-cancelled";

export type VeMediaPickCancelledMessage = VeEditedField & {
  type: typeof VE_MEDIA_PICK_CANCELLED_TYPE;
};

export const VE_MEDIA_PICKED_TYPE = "ve:media-picked";

export type VeMediaPickedMessage = VeEditedField &
  VePickedMedia & {
    type: typeof VE_MEDIA_PICKED_TYPE;
  };

export type VeMediaApiAnswer = { ok: boolean; answer: unknown };

export const VE_MEDIA_OPTIONS_REQUEST_TYPE = "ve:media-options-request";

export type VeMediaOptionsRequestMessage = VeMediaOptionsRequest & {
  type: typeof VE_MEDIA_OPTIONS_REQUEST_TYPE;
  requestId: string;
};

export const VE_MEDIA_OPTIONS_ANSWER_TYPE = "ve:media-options-answer";

export type VeMediaOptionsAnswerMessage = VeMediaApiAnswer & {
  type: typeof VE_MEDIA_OPTIONS_ANSWER_TYPE;
  requestId: string;
};

export const VE_MEDIA_UPLOAD_TYPE = "ve:media-upload";

export type VeMediaUploadMessage = VeEditedField & {
  type: typeof VE_MEDIA_UPLOAD_TYPE;
  requestId: string;
  collection: string;
  file: File;
};

export const VE_MEDIA_UPLOAD_ANSWER_TYPE = "ve:media-upload-answer";

export type VeMediaUploadAnswerMessage = VeMediaApiAnswer & {
  type: typeof VE_MEDIA_UPLOAD_ANSWER_TYPE;
  requestId: string;
};

export const VE_RICH_TEXT_STRUCTURE_TYPE = "ve:rich-text-structure";

export type VeEditorState = Record<string, unknown>;

export type VeRichTextFormats = {
  textFormats: number;
  headings: string[];
  lists: string[];
  hasLinks: boolean;
  hasQuotes: boolean;
};

export const VE_RICH_TEXT_VALUE_PATH = "/visual-editing/rich-text-value";

export type VeRichTextValue = {
  value: VeEditorState | null;
  formats: VeRichTextFormats | null;
};

export type VeRichTextEdit = VeEditedField & {
  state: VeEditorState;
  base?: VeEditorState;
  sentBefore?: VeEditorState;
};

export type VeEdit = VeFieldEdit | VeRichTextEdit;

export const VE_RICH_TEXT_STATE_REQUEST_TYPE = "ve:rich-text-state-request";

export type VeRichTextStateRequestMessage = VeEditedField & {
  type: typeof VE_RICH_TEXT_STATE_REQUEST_TYPE;
};

export const VE_RICH_TEXT_STATE_TYPE = "ve:rich-text-state";

export type VeRichTextStateMessage = VeRichTextEdit & {
  type: typeof VE_RICH_TEXT_STATE_TYPE;
  formats: VeRichTextFormats;
};

export const VE_RICH_TEXT_STATE_REFUSED_TYPE = "ve:rich-text-state-refused";

export type VeRichTextStateRefusedMessage = VeEditedField & {
  type: typeof VE_RICH_TEXT_STATE_REFUSED_TYPE;
  reason: SaveRefusal;
};

export const VE_RICH_TEXT_EDIT_TYPE = "ve:rich-text-edit";

export type VeRichTextEditMessage = VeRichTextEdit & {
  type: typeof VE_RICH_TEXT_EDIT_TYPE;
};

export const VE_RICH_TEXT_EDIT_ENDED_TYPE = "ve:rich-text-edit-ended";

export type VeRichTextEditEndedMessage = VeEditedField & {
  type: typeof VE_RICH_TEXT_EDIT_ENDED_TYPE;
};

export type VeRichTextStructureMessage = VeLiveDocument & {
  type: typeof VE_RICH_TEXT_STRUCTURE_TYPE;
  key: string;
  shape: string;
  state: VeEditorState | null;
};

export type LiveRichTextField = VeDocument & {
  key: string;
};

export type LiveRichTextRequest = {
  field: LiveRichTextField;
  locale?: string;
  state: unknown;
};

export const VE_DOCUMENTS_PATH = "/visual-editing/documents";

export const VE_DOCUMENTS_LIMIT = 50;

export type VeEditedWhere = "inline" | "admin";

export type VeOpensInAdminBecause = "no-drafts" | "read-only";

export type VeDocumentInfo = VeDocument & {
  label: string;
  title?: string;
  inline: VeEditedWhere;
  reason?: VeOpensInAdminBecause;
};

export type VeDocumentsRequest = {
  documents: VeDocument[];
  locale?: string;
};

export const VE_OPEN_FORMS_TYPE = "ve:open-forms";

export const VE_OPEN_FORMS_REQUEST_TYPE = "ve:open-forms-request";

export type VeOpenFormsRequestMessage = {
  type: typeof VE_OPEN_FORMS_REQUEST_TYPE;
};

export const VE_ADMIN_UNLOADED_TYPE = "ve:admin-unloaded";

export type VeAdminUnloadedMessage = {
  type: typeof VE_ADMIN_UNLOADED_TYPE;
};

export const VE_ADMIN_CAPABILITIES = ["rows", "templates", "row-endpoints"] as const;

export type VeAdminCapability = (typeof VE_ADMIN_CAPABILITIES)[number];

export type VeOpenFormsMessage = {
  type: typeof VE_OPEN_FORMS_TYPE;
  takesEdits: VeLiveDocument | null;
  open: VeDocument[];
  supports?: VeAdminCapability[];
};

export const VE_ENDPOINT_REQUEST_TYPE = "ve:endpoint-request";

export const VE_MEDIA_UPLOAD_THROUGH_THE_ADMIN = "media-upload";

export type VeEndpointRequestMessage = {
  type: typeof VE_ENDPOINT_REQUEST_TYPE;
  requestId: string;
  path: string;
  body: unknown;
  file?: File;
};

export const VE_ENDPOINT_ANSWER_TYPE = "ve:endpoint-answer";

export type VeEndpointAnswerMessage = {
  type: typeof VE_ENDPOINT_ANSWER_TYPE;
  requestId: string;
  ok: boolean;
  answer: unknown;
};

export const VE_DOCUMENT_WRITTEN_TYPE = "ve:document-written";

export type VeDocumentWrittenMessage = VeLiveDocument & {
  type: typeof VE_DOCUMENT_WRITTEN_TYPE;
};

export type VeRowsField = VeLiveDocument & {
  path: string;
  key?: string;
};

export type VeBlockOption = {
  slug: string;
  label: string;
  imageURL?: string;
  imageAltText?: string;
  group?: string;
};

export type VeRowSide = "before" | "after";

export type VeRowPlace = {
  beside: string | null;
  side: VeRowSide;
};

export type VeRowOperation =
  | { type: "move"; rowId: string; by: -1 | 1 }
  | (VeRowPlace & { type: "add"; blockType?: string; templateId?: string })
  | { type: "restore"; token: string }
  | { type: "duplicate"; rowId: string }
  | { type: "remove"; rowId: string }
  | { type: "setVisibility"; rowId: string; hidden: boolean };

export const VE_ROW_REFUSALS = [
  "changed",
  "edge",
  "limit",
  "not-editable",
  "busy",
  "failed",
] as const;

export type VeRowRefusal = (typeof VE_ROW_REFUSALS)[number];

export type VeRowOperationAnswer = {
  ok: boolean;
  refusal?: VeRowRefusal;
  newRowId?: string;
  restoreToken?: string;
  cannotBeUndone?: boolean;
  inOneLocaleOnly?: boolean;
};

export const VE_ROW_OPERATION_TYPE = "ve:row-operation";

export type VeRowOperationMessage = VeRowsField & {
  type: typeof VE_ROW_OPERATION_TYPE;
  requestId: string;
  operation: VeRowOperation;
};

export const VE_ROW_OPERATION_ANSWER_TYPE = "ve:row-operation-answer";

export type VeRowOperationAnswerMessage = VeRowOperationAnswer & {
  type: typeof VE_ROW_OPERATION_ANSWER_TYPE;
  requestId: string;
};

export type VeRowsKind = "blocks" | "array";

export type VeRowOptions = {
  kind: VeRowsKind;
  rowIds: string[];
  minRows: number;
  maxRows: number | null;
  canUpdate: boolean;
  readOnly: boolean;
  isSortable: boolean;
  addsRows: boolean;
  blocks: VeBlockOption[];
  hidableRowIds: string[];
  hiddenRowIds: string[];
};

export const VE_ROW_OPTIONS_REQUEST_TYPE = "ve:row-options-request";

export type VeRowOptionsRequestMessage = VeRowsField & {
  type: typeof VE_ROW_OPTIONS_REQUEST_TYPE;
  requestId: string;
  rowId?: string;
};

export const VE_ROW_PREPARE_TYPE = "ve:row-prepare";

export type VeNewRow = { blockType?: string; templateId?: string };

export type VeRowPrepareMessage = VeRowsField &
  VeNewRow & {
    type: typeof VE_ROW_PREPARE_TYPE;
  };

export const VE_ROW_OPTIONS_ANSWER_TYPE = "ve:row-options-answer";

export type VeRowOptionsAnswerMessage = {
  type: typeof VE_ROW_OPTIONS_ANSWER_TYPE;
  requestId: string;
  options: VeRowOptions | null;
};

export const VE_BLOCK_TEMPLATES_PATH = "/visual-editing/block-templates";

export const VE_BLOCK_TEMPLATE_PATH = "/visual-editing/block-template";

export const VE_ROW_OPERATION_PATH = "/visual-editing/row-operation";

export const VE_ROW_OPTIONS_PATH = "/visual-editing/row-options";

export type VeBlockTemplateOption = {
  id: string;
  label: string;
  blockType: string;
  imageURL?: string;
  imageAltText?: string;
};

export type VeBlockTemplateData = {
  id: string;
  blockType: string;
  data: Record<string, unknown>;
};
