import type { CollectionSlug, PayloadRequest } from "payload";

import { ServerResponse } from "../../shared/index.js";
import { authorisedHandles } from "../../shared/access/authorisedHandles.js";
import {
  assignmentsFromRows,
  documentRunStatusOf,
  newestRun,
  reportedRuns,
  type RunRecordStoreFactory,
} from "../../modules/runs/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";
import { isCollectionAvailable } from "../_lib/collection-utils.js";

import { RunInputSchema, type RunConfig } from "./model.js";

const LOST_JOB = "This run has lost its job — cancel it, then start the translation again.";
const NO_RETRY = "This run can no longer be retried — start the translation again.";

export class RunTranslationHandler {
  private readonly config: RunConfig;
  private readonly taskRunnerFactory: TaskRunnerFactory;
  private readonly runRecordStoreFactory: RunRecordStoreFactory;

  constructor(
    config: RunConfig,
    taskRunnerFactory: TaskRunnerFactory,
    runRecordStoreFactory: RunRecordStoreFactory
  ) {
    this.config = config;
    this.taskRunnerFactory = taskRunnerFactory;
    this.runRecordStoreFactory = runRecordStoreFactory;
  }

  async handle(req: PayloadRequest): Promise<Response> {
    const validationResult = RunInputSchema.safeParse(req.routeParams);
    if (validationResult.error)
      return ServerResponse.validationError(validationResult.error.issues);

    const { collection_slug, collection_id } = validationResult.data;

    const collectionSlug = isCollectionAvailable(collection_slug, this.config.availableCollections);
    if (!collectionSlug) {
      return ServerResponse.badRequest("Collection not available for translation");
    }

    const rows = await this.runRecordStoreFactory(req.payload).findByDocument({
      collectionSlug,
      collectionId: collection_id,
    });
    const [run] = assignmentsFromRows(newestRun(rows));
    if (!run) return ServerResponse.notFound("No run found for this document");
    if (!run.startedBy) return ServerResponse.forbidden();

    const { authorised } = await authorisedHandles({
      req,
      mayManageJobs: this.config.mayManageJobs,
      runs: [run],
    });
    const [handle] = authorised;
    if (!handle) return ServerResponse.forbidden();

    const runner = this.taskRunnerFactory.create(req.payload);
    if (!runner.run) {
      return ServerResponse.notImplemented("This runner cannot start a run on demand.");
    }

    const result = await runner.run(handle);
    if (!result.success) {
      if (result.error === "not_found" || result.error === "already_completed") {
        return this.answerForRunWithNoJob(req, collectionSlug, collection_id, handle);
      }
      if (result.error === "already_running") {
        return ServerResponse.tooManyRequests("Translation task is already in progress");
      }
    }

    return ServerResponse.noContent();
  }

  private async answerForRunWithNoJob(
    req: PayloadRequest,
    collectionSlug: CollectionSlug,
    collectionId: string,
    handle: string
  ): Promise<Response> {
    const rows = await this.runRecordStoreFactory(req.payload).findByDocument({
      collectionSlug,
      collectionId,
    });
    const mine = rows.filter((row) => row.handle === handle);
    if (mine.length === 0) return ServerResponse.notFound("No run found for this document");

    const status = documentRunStatusOf(reportedRuns(mine));
    if (status === "queued") return ServerResponse.conflict(LOST_JOB);
    if (status === "running" || status === null) return ServerResponse.noContent();
    return ServerResponse.conflict(NO_RETRY);
  }
}
