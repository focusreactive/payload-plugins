import type { CollectionSlug } from "../../../../types/wire/primitives.js";
import { StubWorld, globalRef } from "./stub-world/model/index.js";
import type { WorldLocales, WorldRules } from "./stub-world/model/index.js";
import { SCENARIOS } from "./stub-world/scenarios/index.js";
import type {
  CancelResponse,
  CollectionRetryResponse,
  EnqueueDocumentRequest,
  EnqueueListRequest,
  EnqueueResponse,
  FieldToTranslate,
} from "../../../../types/wire/ActionBodies.js";
import type { CollectionStatus } from "../../../../types/wire/CollectionStatus.js";
import type { DocumentTranslationState } from "../../../../types/wire/DocumentTranslationState.js";
import type { FieldTranslationResult } from "../../../../types/wire/field-translation.js";
import type { ListTranslationState } from "../../../../types/wire/ListTranslationState.js";
import { ApiRequestError } from "../../../shared/api/errors/ApiRequestError.js";
import { rejectBusyEnqueue } from "../model/rejectBusyEnqueue.js";
import type { DocumentAddress } from "../model/DocumentAddress.types.js";
import type {
  CancelRunsRequest,
  DismissOneRequest,
  EnqueueOneRequest,
  ListStateRequest,
  TranslationRepository,
} from "../model/TranslationRepository.js";

const keyOf = (document: DocumentAddress): string => {
  return document.kind === "global"
    ? `global:${document.global}`
    : `${document.collection}:${document.id}`;
};

const refOf = (document: DocumentAddress) => {
  return document.kind === "global"
    ? globalRef(document.global)
    : { collection: document.collection, id: document.id };
};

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
    const state = this.world.documentState(refOf(document), this.locales);
    if (document.kind === "collection") return state;
    const { collection: _collection, id: _id, ...rest } = state;
    return { global: document.global, ...rest };
  }

  async getListState({
    collection,
    ids,
    countUnmatched = false,
  }: ListStateRequest): Promise<ListTranslationState> {
    const knownIds = ids.filter((id) =>
      this.known.has(keyOf({ kind: "collection", collection, id }))
    );
    return this.world.listState(
      collection,
      knownIds,
      this.locales,
      countUnmatched && !this.unmatchedCountFails
    );
  }

  async getCollectionStatus(collection: CollectionSlug): Promise<CollectionStatus> {
    const ids = this.documents.flatMap((document) =>
      document.kind === "collection" && document.collection === collection ? [document.id] : []
    );
    return this.world.collectionStatus(collection, ids, this.locales);
  }

  async enqueueDocument(request: EnqueueOneRequest): Promise<EnqueueResponse> {
    if ("global" in request) return await this.queueGlobal(request.global, request.target_lng);
    return await this.queue(request);
  }

  private async queueGlobal(
    global: string,
    target: EnqueueDocumentRequest["target_lng"]
  ): Promise<EnqueueResponse> {
    const document: DocumentAddress = { kind: "global", global };
    this.mustExist(document);
    const { collection, id } = globalRef(global);
    const targets = typeof target === "string" ? [target] : target;
    const { queued, busy } = this.world.enqueue(collection, [id], targets, this.locales);
    return rejectBusyEnqueue({
      success: true,
      queued,
      ...(busy.length > 0 ? { busy: [global] } : {}),
    } satisfies EnqueueResponse);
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

  async cancel(request: CancelRunsRequest): Promise<CancelResponse> {
    if ("global" in request) {
      const refused = this.world.cancel([globalRef(request.global)]);
      return { refused: refused.length > 0 ? [request.global] : [] };
    }
    return {
      refused: this.world.cancel(request.ids.map((id) => ({ collection: request.collection, id }))),
    };
  }

  async retryCollection(collection: CollectionSlug): Promise<CollectionRetryResponse> {
    return this.world.retryFailed(collection);
  }

  async runNow(document: DocumentAddress): Promise<void> {
    const outcome = this.world.runNow(refOf(document));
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

  async dismissStaleness(request: DismissOneRequest): Promise<void> {
    const document =
      "global" in request
        ? globalRef(request.global)
        : { collection: request.collection_slug, id: request.collection_id };
    this.world.dismiss(document, request.target_lng, this.locales);
  }

  async translateField(
    document: DocumentAddress,
    _field: FieldToTranslate
  ): Promise<FieldTranslationResult> {
    this.mustExist(document);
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
