import type { PayloadRequest } from "payload";

import { storedKeyOf } from "../../../core/domain/document-address/index.js";
import { ServerResponse } from "../../shared/index.js";
import { GlobalAddressSchema } from "../../shared/validation/index.js";
import { authorisedHandles } from "../../shared/access/authorisedHandles.js";
import {
  assignmentsFromRows,
  type RunRecord,
  type RunRecordStoreFactory,
} from "../../modules/runs/index.js";
import type { TaskRunner, TaskRunnerFactory } from "../../modules/task-runner/index.js";
import {
  isCollectionAvailable,
  refusalOfUnavailable,
  routeAddress,
  tooManyDocuments,
} from "../_lib/index.js";

import { CancelInputSchema, type CancelConfig } from "./model.js";

/**
 * Which documents a set of refused runs stands for. Answered in documents rather than run handles:
 * under `select_all` the caller never named the runs, so handing their handles back would publish
 * the one thing this route stopped carrying.
 */
const documentsOf = (handles: readonly string[], rows: readonly RunRecord[]): string[] => {
  const refused = new Set(handles);
  return [...new Set(rows.filter((row) => refused.has(row.handle)).map((row) => row.collectionId))];
};

/**
 * Stops the live runs of the documents a request names, as far as the runner can.
 *
 * Cancelling never stops a locale already being translated — the runner says so in its own event
 * contract — so this reaches what the queue still holds, not what a worker has in hand.
 */
export class CancelHandler {
  private readonly config: CancelConfig;
  private readonly taskRunnerFactory: TaskRunnerFactory;
  private readonly runRecordStoreFactory: RunRecordStoreFactory;

  constructor(
    config: CancelConfig,
    taskRunnerFactory: TaskRunnerFactory,
    runRecordStoreFactory: RunRecordStoreFactory
  ) {
    this.config = config;
    this.taskRunnerFactory = taskRunnerFactory;
    this.runRecordStoreFactory = runRecordStoreFactory;
  }

  private async endTheRunsThatAreStillOpen(
    req: PayloadRequest,
    live: readonly RunRecord[],
    authorised: readonly string[]
  ): Promise<void> {
    const mine = new Set<string>(authorised);
    for (const row of live) {
      if (!mine.has(row.handle)) continue;
      await this.taskRunnerFactory.report(
        req.payload,
        { handle: row.handle, targetLng: row.targetLng },
        { state: "cancelled" }
      );
    }
  }

  async handle(req: PayloadRequest): Promise<Response> {
    const validationResult = CancelInputSchema.safeParse(await req.json?.());
    if (validationResult.error) {
      return ServerResponse.validationError(validationResult.error.issues);
    }

    const { collection_slug, collection_id, select_all } = validationResult.data;

    if (select_all && !(await this.config.mayTranslateInBulk(req))) {
      return ServerResponse.forbidden();
    }

    const allowed = this.config.maxDocumentsPerRequest;
    if (collection_id.length > allowed) {
      return ServerResponse.badRequest(tooManyDocuments(collection_id.length, allowed));
    }

    const collectionSlug = isCollectionAvailable(collection_slug, this.config.managed.collections);
    if (!collectionSlug) {
      return ServerResponse.badRequest("Collection not available for translation");
    }

    const runner = this.taskRunnerFactory.create(req.payload);
    if (!runner.stop) return ServerResponse.notImplemented("This runner cannot stop work.");

    const runs = this.runRecordStoreFactory(req.payload);
    const live = select_all
      ? await runs.findLiveInCollection(collectionSlug)
      : await runs.findLiveForDocuments(collectionSlug, collection_id);

    const refused = await this.stopWhatMayBeStopped(req, { stop: runner.stop.bind(runner), live });

    if (refused.length === 0) return ServerResponse.noContent();
    return ServerResponse.success({ refused: documentsOf(refused, live) });
  }

  async handleGlobal(req: PayloadRequest): Promise<Response> {
    const parsed = routeAddress(req, GlobalAddressSchema);
    if (!parsed.parsed) return parsed.refusal;

    const unavailable = refusalOfUnavailable(parsed.address, this.config.managed, req.payload);
    if (unavailable) return unavailable;

    const runner = this.taskRunnerFactory.create(req.payload);
    if (!runner.stop) return ServerResponse.notImplemented("This runner cannot stop work.");

    const live = await this.runRecordStoreFactory(req.payload).findLiveByDocument(
      storedKeyOf(parsed.address)
    );
    const refused = await this.stopWhatMayBeStopped(req, { stop: runner.stop.bind(runner), live });
    return ServerResponse.success({ refused: refused.length > 0 });
  }

  private async stopWhatMayBeStopped(
    req: PayloadRequest,
    { stop, live }: { stop: NonNullable<TaskRunner["stop"]>; live: readonly RunRecord[] }
  ): Promise<string[]> {
    const { authorised, refused } = await authorisedHandles({
      req,
      mayManageJobs: this.config.mayManageJobs,
      runs: assignmentsFromRows(live),
    });

    await stop(authorised);
    await this.endTheRunsThatAreStillOpen(req, live, authorised);
    return refused;
  }
}
