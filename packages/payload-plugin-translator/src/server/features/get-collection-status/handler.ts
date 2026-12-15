import type { PayloadRequest } from "payload";

import type { CollectionStatus } from "../../../types/wire/CollectionStatus.js";
import { ServerResponse } from "../../shared/index.js";
import type { RunRecordStoreFactory } from "../../modules/runs/index.js";
import { reportedRuns } from "../../modules/runs/index.js";
import { isCollectionAvailable } from "../_lib/collection-utils.js";
import { retryableForCaller } from "../_lib/retryableForCaller.js";
import type { RetryableQuery } from "../_lib/retryableForCaller.types.js";
import type { AuthorisedHandle } from "../../shared/access/authorised.js";
import { visibleIds } from "../../shared/payload/collections.js";

import { GetCollectionStatusInputSchema } from "./model.js";
import type { GetCollectionStatusConfig } from "./model.js";

/** What a collection is doing: runs in flight, plus failures inside the configured window. */
export class GetCollectionStatusHandler {
  private readonly config: GetCollectionStatusConfig;
  private readonly runRecordStoreFactory: RunRecordStoreFactory;

  constructor(config: GetCollectionStatusConfig, runRecordStoreFactory: RunRecordStoreFactory) {
    this.config = config;
    this.runRecordStoreFactory = runRecordStoreFactory;
  }

  async handle(req: PayloadRequest): Promise<Response> {
    const validationResult = GetCollectionStatusInputSchema.safeParse(req.routeParams);
    if (validationResult.error) {
      return ServerResponse.validationError(validationResult.error.issues);
    }

    const collectionSlug = isCollectionAvailable(
      validationResult.data.collection_slug,
      this.config.availableCollections
    );

    if (!collectionSlug) {
      return ServerResponse.badRequest("Collection not available for translation");
    }

    const { failedWindowMs } = this.config;
    const store = this.runRecordStoreFactory(req.payload);
    const since = new Date(Date.now() - failedWindowMs);
    const [live, failed] = await Promise.all([
      store.findLiveInCollection(collectionSlug),
      store.findRecentlyUndeliveredInCollection(collectionSlug, since),
    ]);
    const shown = reportedRuns([...live, ...failed]);

    const visible = await visibleIds(
      req.payload,
      collectionSlug,
      shown.map(({ row }) => row.collectionId),
      req.user
    );

    const retryable = await this.retryableByCaller({ req, collectionSlug, runs: store, since });

    const answer: CollectionStatus = {
      failed_window_ms: failedWindowMs,
      docs: shown
        .filter(({ row }) => visible.has(row.collectionId))
        .map(({ row, status }) => ({
          status,
          collection_id: row.collectionId,
          target_lng: row.targetLng,
        })),
      ...(retryable && { retry: { documents: retryable.length } }),
    };
    return ServerResponse.success(answer);
  }

  private async retryableByCaller(
    query: Omit<RetryableQuery, "mayManageJobs">
  ): Promise<AuthorisedHandle[] | undefined> {
    const { countRetryableWith } = this.config;
    if (!countRetryableWith || !(await countRetryableWith.mayTranslateInBulk(query.req))) {
      return undefined;
    }
    return await retryableForCaller({ ...query, mayManageJobs: countRetryableWith.mayManageJobs });
  }
}
