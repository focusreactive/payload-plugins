import type { PayloadRequest } from "payload";

import {
  storedKeyOf,
  type CollectionAddress,
  type DocumentAddress,
  type GlobalAddress,
} from "../../../core/domain/document-address/index.js";

import { ServerResponse } from "../../shared/index.js";
import { NO_LOCALIZATION } from "../../shared/http/readRefusals.js";
import { CollectionAddressSchema, GlobalAddressSchema } from "../../shared/validation/index.js";
import { authorisedToStart } from "../../shared/access/authorisedToStart.js";
import {
  assignmentsFromRows,
  newestRun,
  type RunRecordStore,
  type RunRecordStoreFactory,
} from "../../modules/runs/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";
import type { RunResult } from "../../modules/task-runner/types.js";
import {
  answerForRunWithNoJob,
  putBackOnTheQueue,
  readLocales,
  refusalOfUnavailable,
  requireReadableDocument,
  routeAddress,
} from "../_lib/index.js";

import { RUNNER_CANNOT_RETRY } from "./model.js";
import type { RetryConfig } from "./RetryConfig.types.js";

const COULD_NOT_RETRY = "This run could not be put back on the queue — try again.";

export class RetryTranslationHandler {
  private readonly config: RetryConfig;
  private readonly taskRunnerFactory: TaskRunnerFactory;
  private readonly runRecordStoreFactory: RunRecordStoreFactory;

  constructor(
    config: RetryConfig,
    taskRunnerFactory: TaskRunnerFactory,
    runRecordStoreFactory: RunRecordStoreFactory
  ) {
    this.config = config;
    this.taskRunnerFactory = taskRunnerFactory;
    this.runRecordStoreFactory = runRecordStoreFactory;
  }

  async handle(req: PayloadRequest): Promise<Response> {
    const parsed = routeAddress<CollectionAddress>(req, CollectionAddressSchema);
    if (!parsed.parsed) return parsed.refusal;
    return await this.answer(req, parsed.address);
  }

  async handleGlobal(req: PayloadRequest): Promise<Response> {
    const parsed = routeAddress<GlobalAddress>(req, GlobalAddressSchema);
    if (!parsed.parsed) return parsed.refusal;
    return await this.answer(req, parsed.address);
  }

  private async answer(req: PayloadRequest, document: DocumentAddress): Promise<Response> {
    const unavailable = refusalOfUnavailable(document, this.config.managed, req.payload);
    if (unavailable) return unavailable;

    const locales = readLocales(req);
    if (!locales) return ServerResponse.badRequest(NO_LOCALIZATION);

    const found = await requireReadableDocument({ req, document, sourceLocale: locales.source });
    if (!found.readable) return found.refusal;

    return await this.retryNewestRun(req, found.document.address);
  }

  private async retryNewestRun(req: PayloadRequest, address: DocumentAddress): Promise<Response> {
    const runs = this.runRecordStoreFactory(req.payload);
    const [run] = assignmentsFromRows(newestRun(await runs.findByDocument(storedKeyOf(address))));
    if (!run) return ServerResponse.notFound("No run found for this document");

    const { authorised } = await authorisedToStart({
      req,
      mayManageJobs: this.config.mayManageJobs,
      runs: [run],
    });
    if (authorised.length === 0) return ServerResponse.forbidden();

    const runner = this.taskRunnerFactory.create(req.payload);
    if (!runner.retry) return ServerResponse.notImplemented(RUNNER_CANNOT_RETRY);

    const [result] = await putBackOnTheQueue({
      req,
      runner: { retry: runner.retry.bind(runner) },
      runRecordStoreFactory: this.runRecordStoreFactory,
      handles: authorised,
    });
    return await this.answerFor(result, runs, address, run.handle);
  }

  private async answerFor(
    result: RunResult | undefined,
    runs: RunRecordStore,
    address: DocumentAddress,
    handle: string
  ): Promise<Response> {
    if (result?.success) return ServerResponse.noContent();
    if (result?.error === "already_running") {
      return ServerResponse.tooManyRequests("Translation task is already in progress");
    }
    if (result?.error === "could_not_retry")
      return ServerResponse.internalServerError(COULD_NOT_RETRY);
    return await answerForRunWithNoJob(runs, address, handle);
  }
}
