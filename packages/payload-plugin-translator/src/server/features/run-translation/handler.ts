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
import { authorisedHandles } from "../../shared/access/authorisedHandles.js";
import {
  assignmentsFromRows,
  documentRunStatusOf,
  newestRun,
  reportedRuns,
  type RunRecordStoreFactory,
} from "../../modules/runs/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";
import {
  readLocales,
  refusalOfUnavailable,
  requireReadableDocument,
  routeAddress,
  type ReadableDocument,
} from "../_lib/index.js";

import type { RunConfig } from "./model.js";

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

    const found = await requireReadableDocument({
      req,
      document,
      sourceLocale: locales.source,
    });
    if (!found.readable) return found.refusal;

    return await this.startNewestRun(req, found.document);
  }

  private async startNewestRun(req: PayloadRequest, readable: ReadableDocument): Promise<Response> {
    const { address } = readable;
    const rows = await this.runRecordStoreFactory(req.payload).findByDocument(storedKeyOf(address));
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
        return this.answerForRunWithNoJob(req, address, handle);
      }
      if (result.error === "already_running") {
        return ServerResponse.tooManyRequests("Translation task is already in progress");
      }
    }

    return ServerResponse.noContent();
  }

  private async answerForRunWithNoJob(
    req: PayloadRequest,
    address: DocumentAddress,
    handle: string
  ): Promise<Response> {
    const rows = await this.runRecordStoreFactory(req.payload).findByDocument(storedKeyOf(address));
    const mine = rows.filter((row) => row.handle === handle);
    if (mine.length === 0) return ServerResponse.notFound("No run found for this document");

    const status = documentRunStatusOf(reportedRuns(mine));
    if (status === "queued") return ServerResponse.conflict(LOST_JOB);
    if (status === "running" || status === null) return ServerResponse.noContent();
    return ServerResponse.conflict(NO_RETRY);
  }
}
