import type {
  CancelResponse,
  CollectionRetryResponse,
  DismissGlobalStalenessRequest,
  DismissStalenessRequest,
  EnqueueDocumentRequest,
  EnqueueGlobalRequest,
  EnqueueListRequest,
  EnqueueResponse,
  FieldToTranslate,
} from "../../../../types/wire/ActionBodies.js";
import type { CollectionStatus } from "../../../../types/wire/CollectionStatus.js";
import type { DocumentTranslationState } from "../../../../types/wire/DocumentTranslationState.js";
import type { FieldTranslationResult } from "../../../../types/wire/field-translation.js";
import type { ListTranslationState } from "../../../../types/wire/ListTranslationState.js";
import type { CollectionSlug, DocumentId } from "../../../../types/wire/primitives.js";
import type { DocumentAddress } from "./DocumentAddress.types.js";

export type EnqueueOneRequest =
  | EnqueueDocumentRequest
  | (EnqueueGlobalRequest & { global: string });

export type ListStateRequest = {
  collection: CollectionSlug;
  ids: readonly DocumentId[];
  countUnmatched?: boolean;
};

export type CancelDocumentsRequest = {
  collection: CollectionSlug;
  ids: readonly [DocumentId, ...DocumentId[]];
};

export type DismissOneRequest =
  | DismissStalenessRequest
  | (DismissGlobalStalenessRequest & { global: string });

export type CancelRunsRequest = CancelDocumentsRequest | { global: string };

export interface TranslationRepository {
  getDocumentState(document: DocumentAddress): Promise<DocumentTranslationState>;

  getListState(request: ListStateRequest): Promise<ListTranslationState>;

  getCollectionStatus(collection: CollectionSlug): Promise<CollectionStatus>;

  enqueueDocument(request: EnqueueOneRequest): Promise<EnqueueResponse>;

  enqueueList(request: EnqueueListRequest): Promise<EnqueueResponse>;

  cancel(request: CancelRunsRequest): Promise<CancelResponse>;

  retryCollection(collection: CollectionSlug): Promise<CollectionRetryResponse>;

  runNow(document: DocumentAddress): Promise<void>;

  dismissStaleness(request: DismissOneRequest): Promise<void>;

  translateField(
    document: DocumentAddress,
    field: FieldToTranslate
  ): Promise<FieldTranslationResult>;
}
