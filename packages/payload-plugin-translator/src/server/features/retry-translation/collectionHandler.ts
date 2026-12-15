import type { PayloadRequest } from "payload";

import type { CollectionRetryResponse } from "../../../types/wire/ActionBodies.js";
import { ServerResponse } from "../../shared/index.js";
import type { RunRecordStoreFactory } from "../../modules/runs/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";
import { isCollectionAvailable, putBackOnTheQueue, retryableForCaller } from "../_lib/index.js";

import { CollectionRetryInputSchema, RUNNER_CANNOT_RETRY } from "./model.js";
import type { CollectionRetryConfig } from "./RetryConfig.types.js";

export class RetryCollectionHandler {
  private readonly config: CollectionRetryConfig;
  private readonly taskRunnerFactory: TaskRunnerFactory;
  private readonly runRecordStoreFactory: RunRecordStoreFactory;

  constructor(
    config: CollectionRetryConfig,
    taskRunnerFactory: TaskRunnerFactory,
    runRecordStoreFactory: RunRecordStoreFactory
  ) {
    this.config = config;
    this.taskRunnerFactory = taskRunnerFactory;
    this.runRecordStoreFactory = runRecordStoreFactory;
  }

  async handle(req: PayloadRequest): Promise<Response> {
    const params = CollectionRetryInputSchema.safeParse(req.routeParams);
    if (params.error) return ServerResponse.validationError(params.error.issues);

    const collectionSlug = isCollectionAvailable(
      params.data.collection_slug,
      this.config.managed.collections
    );
    if (!collectionSlug)
      return ServerResponse.badRequest("Collection not available for translation");

    const runner = this.taskRunnerFactory.create(req.payload);
    if (!runner.retry) return ServerResponse.notImplemented(RUNNER_CANNOT_RETRY);

    const plan = await retryableForCaller({
      req,
      collectionSlug,
      runs: this.runRecordStoreFactory(req.payload),
      mayManageJobs: this.config.mayManageJobs,
      since: new Date(Date.now() - this.config.failedWindowMs),
    });
    const handles = plan.slice(0, this.config.maxDocumentsPerRequest);
    if (handles.length === 0) {
      return ServerResponse.success({
        queued: 0,
        skipped: 0,
        more: false,
      } satisfies CollectionRetryResponse);
    }

    const results = await putBackOnTheQueue({
      req,
      runner: { retry: runner.retry.bind(runner) },
      runRecordStoreFactory: this.runRecordStoreFactory,
      handles,
    });
    const queued = results.filter((result) => result.success).length;
    return ServerResponse.success({
      queued,
      skipped: results.length - queued,
      more: plan.length > handles.length,
    } satisfies CollectionRetryResponse);
  }
}
