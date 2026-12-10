import type { CollectionSlug } from "../../../../types/wire/primitives.js";
import { StubWorld } from "./stub-world/model/index.js";
import type { WorldLocales, WorldRules } from "./stub-world/model/index.js";
import { SCENARIOS } from "./stub-world/scenarios/index.js";
import type {
  CancelResponse,
  DismissStalenessRequest,
  EnqueueDocumentRequest,
  EnqueueListRequest,
  EnqueueResponse,
  FieldTranslationRequest,
} from "../../../../types/wire/ActionBodies.js";
import type { CollectionStatus } from "../../../../types/wire/CollectionStatus.js";
import type { DocumentTranslationState } from "../../../../types/wire/DocumentTranslationState.js";
import type { FieldTranslationResult } from "../../../../types/wire/field-translation.js";
import type { ListTranslationState } from "../../../../types/wire/ListTranslationState.js";
import { ApiRequestError } from "../../../shared/api/errors/ApiRequestError.js";
import { rejectBusyEnqueue } from "../model/rejectBusyEnqueue.js";
import type {
  CancelDocumentsRequest,
  DocumentAddress,
  ListStateRequest,
  TranslationRepository,
} from "../model/TranslationRepository.js";

const keyOf = ({ collection, id }: DocumentAddress): string => `${collection}:${id}`;

export class InMemoryTranslationRepository implements TranslationRepository {
  readonly world: StubWorld;
  private readonly documents: readonly DocumentAddress[];
  private readonly known: ReadonlySet<string>;
  private readonly locales: WorldLocales;
  unmatchedCountFails = false;

  constructor(
    documents: readonly DocumentAddress[],
    locales: WorldLocales,
    rules: WorldRules = SCENARIOS.empty
  ) {
    this.world = new StubWorld(rules);
    this.documents = documents;
    this.known = new Set(documents.map(keyOf));
    this.locales = locales;
  }

  async getDocumentState(document: DocumentAddress): Promise<DocumentTranslationState> {
    this.mustExist(document);
    return this.world.documentState(document, this.locales);
  }

  async getListState({
    collection,
    ids,
    countUnmatched = false,
  }: ListStateRequest): Promise<ListTranslationState> {
    const knownIds = ids.filter((id) => this.known.has(keyOf({ collection, id })));
    return this.world.listState(
      collection,
      knownIds,
      this.locales,
      countUnmatched && !this.unmatchedCountFails
    );
  }

  async getCollectionStatus(collection: CollectionSlug): Promise<CollectionStatus> {
    const ids = this.documents
      .filter((document) => document.collection === collection)
      .map(({ id }) => id);
    return this.world.collectionStatus(collection, ids, this.locales);
  }

  async enqueueDocument(request: EnqueueDocumentRequest): Promise<EnqueueResponse> {
    return await this.queue(request);
  }

  async enqueueList(request: EnqueueListRequest): Promise<EnqueueResponse> {
    return await this.queue(request);
  }

  private async queue(
    request: EnqueueDocumentRequest | EnqueueListRequest
  ): Promise<EnqueueResponse> {
    const targets =
      typeof request.target_lng === "string" ? [request.target_lng] : request.target_lng;
    const { queued, refused, busy, assignments } = this.world.enqueue(
      request.collection_slug,
      request.collection_id,
      targets,
      this.locales
    );
    const answer: EnqueueResponse = { success: true, queued, refused, busy, assignments };
    return rejectBusyEnqueue(answer);
  }

  async cancel({ collection, ids }: CancelDocumentsRequest): Promise<CancelResponse> {
    return { refused: this.world.cancel(ids.map((id) => ({ collection, id }))) };
  }

  async runNow(document: DocumentAddress): Promise<void> {
    const outcome = this.world.runNow(document);
    if (outcome === "unknown") {
      throw new ApiRequestError("not-found", "No run found for this document");
    }
    if (outcome === "refused") {
      throw new ApiRequestError("forbidden", "Forbidden", { status: 403 });
    }
    if (outcome === "already-running") {
      throw new ApiRequestError("busy", "Translation task is already in progress");
    }
  }

  async dismissStaleness(request: DismissStalenessRequest): Promise<void> {
    const document = { collection: request.collection_slug, id: request.collection_id };
    this.world.dismiss(document, request.target_lng, this.locales);
  }

  async translateField(request: FieldTranslationRequest): Promise<FieldTranslationResult> {
    this.mustExist({ collection: request.collection_slug, id: request.doc_id });
    return {
      status: "noop",
      notice: {
        level: "info",
        reason: "not-translatable",
        message: "The fake does not translate.",
      },
    };
  }

  private mustExist(document: DocumentAddress): void {
    if (!this.known.has(keyOf(document))) {
      throw new ApiRequestError("not-found", `No document ${keyOf(document)}`);
    }
  }
}
