import type { DocumentId, LeafAddress, LocaleCode } from "./primitives.js";

export type WireEnvelope<Body> = { data: Body };
export type RuleFilterBody = { kind: "rule"; name: string };
export type TranslationFilterBody = { kind: "leaves"; addresses: LeafAddress[] } | RuleFilterBody;

type EnqueueCommon = {
  target_lng: LocaleCode | LocaleCode[];
  collection_slug: string;
  publish_on_translation?: boolean;
  rebuild?: boolean;
  unlinked_lists?: "skip" | "append" | "replace" | "rebuild";
};

type ListAnswersBody = Record<LeafAddress, "append" | "replace">;

export type LocaleScopeBody = {
  filters?: TranslationFilterBody[];
  unlinked_list_answers?: ListAnswersBody;
};

export type EnqueueDocumentRequest = EnqueueCommon & {
  collection_id: [DocumentId];
  filters?: TranslationFilterBody[];
  unlinked_list_answers?: ListAnswersBody;
  locale_scopes?: Record<LocaleCode, LocaleScopeBody>;
};

export type EnqueueListRequest = EnqueueCommon & {
  collection_id: [DocumentId, ...DocumentId[]];
  select_all?: boolean;
  filters?: RuleFilterBody[];
};

export type EnqueueAssignmentBody = {
  collection_slug: string;
  collection_id: DocumentId;
  target_lng: LocaleCode;
};

export type EnqueueResponse = {
  success: true;
  queued: number;
  refused?: readonly DocumentId[];
  busy?: readonly DocumentId[];
  up_to_date?: readonly Pick<EnqueueAssignmentBody, "collection_id" | "target_lng">[];
  assignments?: readonly EnqueueAssignmentBody[];
};

export type CancelRequest =
  | { collection_slug: string; collection_id: [DocumentId, ...DocumentId[]] }
  | { collection_slug: string; select_all: true };
export type CancelResponse = { refused: readonly DocumentId[] };

/**
 * What a collection retry answers: `queued` runs were put back, `skipped` were not, and `more` says
 * the request limit stopped it short, so a second click retries the rest.
 *
 * @since 2.2.0
 */
export type CollectionRetryResponse = { queued: number; skipped: number; more: boolean };

export type DismissStalenessRequest = {
  collection_slug: string;
  collection_id: DocumentId;
  target_lng: LocaleCode;
};

export type FieldTranslationRequest = {
  collection_slug: string;
  field_path: string;
  target_lng: LocaleCode;
  doc_id: DocumentId;
};

type WithoutCollection<Body> = Omit<Body, "collection_slug" | "collection_id">;

export type EnqueueGlobalRequest = WithoutCollection<EnqueueDocumentRequest>;
export type EnqueueGlobalResponse = Omit<
  EnqueueResponse,
  "refused" | "busy" | "up_to_date" | "assignments"
> & {
  refused?: true;
  busy?: true;
  assignments?: readonly Omit<EnqueueAssignmentBody, "collection_slug" | "collection_id">[];
};
export type CancelGlobalResponse = { refused: boolean };
export type FieldToTranslate = Omit<FieldTranslationRequest, "collection_slug" | "doc_id">;
export type DismissGlobalStalenessRequest = WithoutCollection<DismissStalenessRequest>;
