import type { CollectionSlug } from "../../../../types/wire/primitives.js";
import type {
  CancelGlobalResponse,
  CancelRequest,
  CancelResponse,
  CollectionRetryResponse,
  EnqueueGlobalResponse,
  EnqueueListRequest,
  EnqueueResponse,
  FieldToTranslate,
  WireEnvelope,
} from "../../../../types/wire/ActionBodies.js";
import type { CollectionStatus } from "../../../../types/wire/CollectionStatus.js";
import type { DocumentTranslationState } from "../../../../types/wire/DocumentTranslationState.js";
import { ENDPOINTS } from "../../../../types/wire/endpoints.js";
import type { EndpointName } from "../../../../types/wire/endpoints.js";
import type { FieldTranslationResult } from "../../../../types/wire/field-translation.js";
import type { ListTranslationState } from "../../../../types/wire/ListTranslationState.js";
import type { ApiRequest } from "../../../shared/api/createRequest.js";
import { rejectBusyEnqueue } from "../model/rejectBusyEnqueue.js";
import type { DocumentAddress } from "../model/DocumentAddress.types.js";
import type {
  CancelRunsRequest,
  DismissOneRequest,
  EnqueueOneRequest,
  ListStateRequest,
  TranslationRepository,
} from "../model/TranslationRepository.js";

/** The field route translates synchronously, over a provider budgeted at 60 s in the sandbox. */
export const FIELD_TRANSLATION_TIMEOUT_MS = 90_000;

type PathParamsOf<Path extends string> = Path extends `${string}:${infer Name}/${infer Rest}`
  ? Name | PathParamsOf<`/${Rest}`>
  : Path extends `${string}:${infer Name}`
    ? Name
    : never;

type RouteParams<Name extends EndpointName> = Record<
  PathParamsOf<(typeof ENDPOINTS)[Name]["path"]>,
  string
>;

function route<Name extends EndpointName>(name: Name, params: RouteParams<Name>) {
  const { method, path } = ENDPOINTS[name];
  const values: Record<string, string> = params;
  const filled = path.replace(/:(\w+)/gu, (_, key: string) =>
    encodeURIComponent(values[key] ?? "")
  );
  return { method, path: filled };
}

function namedByGlobal(global: string, answer: EnqueueGlobalResponse): EnqueueResponse {
  const { refused, busy, assignments: _assignments, ...rest } = answer;
  return {
    ...rest,
    ...(refused ? { refused: [global] } : {}),
    ...(busy ? { busy: [global] } : {}),
  };
}

export class HttpTranslationRepository implements TranslationRepository {
  private readonly request: ApiRequest;

  constructor(request: ApiRequest) {
    this.request = request;
  }

  async getDocumentState(document: DocumentAddress): Promise<DocumentTranslationState> {
    const { method, path } =
      document.kind === "global"
        ? route("globalDocumentState", { global_slug: document.global })
        : route("documentState", {
            collection_slug: document.collection,
            collection_id: document.id,
          });
    const answer = await this.request<WireEnvelope<DocumentTranslationState>>(path, { method });
    return answer.data;
  }

  async getListState({
    collection,
    ids,
    countUnmatched,
  }: ListStateRequest): Promise<ListTranslationState> {
    const { method, path } = route("listState", { collection_slug: collection });
    const answer = await this.request<WireEnvelope<ListTranslationState>>(path, {
      method,
      query: { ids: ids.join(","), ...(countUnmatched ? { unmatched: "1" } : {}) },
    });
    return answer.data;
  }

  async getCollectionStatus(collection: CollectionSlug): Promise<CollectionStatus> {
    const { method, path } = route("collectionStatus", { collection_slug: collection });
    const answer = await this.request<WireEnvelope<CollectionStatus>>(path, { method });
    return answer.data;
  }

  async enqueueDocument(request: EnqueueOneRequest): Promise<EnqueueResponse> {
    if (!("global" in request)) return await this.queue("enqueue", request);

    const { global, ...body } = request;
    const { method, path } = route("globalEnqueue", { global_slug: global });
    const answer = await this.request<WireEnvelope<EnqueueGlobalResponse>>(path, { method, body });
    return rejectBusyEnqueue(namedByGlobal(global, answer.data));
  }

  async enqueueList(request: EnqueueListRequest): Promise<EnqueueResponse> {
    return await this.queue("enqueueList", request);
  }

  private async queue(
    endpoint: "enqueue" | "enqueueList",
    body: Exclude<EnqueueOneRequest, { global: string }> | EnqueueListRequest
  ): Promise<EnqueueResponse> {
    const { method, path } = route(endpoint, {});
    const answer = await this.request<WireEnvelope<EnqueueResponse>>(path, { method, body });
    return rejectBusyEnqueue(answer.data);
  }

  async cancel(request: CancelRunsRequest): Promise<CancelResponse> {
    if ("global" in request) return await this.cancelGlobal(request.global);

    const { method, path } = route("cancel", {});
    const body: CancelRequest = {
      collection_slug: request.collection,
      collection_id: [...request.ids],
    };
    const answer = await this.request<WireEnvelope<CancelResponse> | undefined>(path, {
      method,
      body,
    });
    return answer?.data ?? { refused: [] };
  }

  private async cancelGlobal(global: string): Promise<CancelResponse> {
    const { method, path } = route("globalCancel", { global_slug: global });
    const answer = await this.request<WireEnvelope<CancelGlobalResponse> | undefined>(path, {
      method,
    });
    return { refused: answer?.data.refused ? [global] : [] };
  }

  async retryCollection(collection: CollectionSlug): Promise<CollectionRetryResponse> {
    const { method, path } = route("collectionRetry", { collection_slug: collection });
    const answer = await this.request<WireEnvelope<CollectionRetryResponse>>(path, { method });
    return answer.data;
  }

  async runNow(document: DocumentAddress): Promise<void> {
    const { method, path } =
      document.kind === "global"
        ? route("globalRunNow", { global_slug: document.global })
        : route("runNow", { collection_slug: document.collection, collection_id: document.id });
    await this.request(path, { method });
  }

  async dismissStaleness(request: DismissOneRequest): Promise<void> {
    if (!("global" in request)) {
      const { method, path } = route("dismissStaleness", {});
      await this.request(path, { method, body: request });
      return;
    }
    const { global, ...body } = request;
    const { method, path } = route("globalDismissStaleness", { global_slug: global });
    await this.request(path, { method, body });
  }

  async translateField(
    document: DocumentAddress,
    field: FieldToTranslate
  ): Promise<FieldTranslationResult> {
    const { method, path, body } =
      document.kind === "global"
        ? { ...route("globalTranslateField", { global_slug: document.global }), body: field }
        : {
            ...route("translateField", {}),
            body: { collection_slug: document.collection, doc_id: document.id, ...field },
          };
    const answer = await this.request<WireEnvelope<FieldTranslationResult>>(path, {
      method,
      body,
      timeout: FIELD_TRANSLATION_TIMEOUT_MS,
    });
    return answer.data;
  }
}
