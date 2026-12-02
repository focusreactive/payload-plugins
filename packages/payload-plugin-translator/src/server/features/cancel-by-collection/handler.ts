import type { PayloadRequest } from "payload";

import { ServerResponse } from "../../shared/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";
import { documentAccess, isCollectionAvailable } from "../_lib/collection-utils.js";

import { CancelByCollectionInputSchema } from "./model.js";
import type { CancelConfig } from "./model.js";

/** Cancels every queued job for a collection; jobs in flight are left alone. */
export class CancelByCollectionHandler {
  constructor(
    private readonly config: CancelConfig,
    private readonly taskRunnerFactory: TaskRunnerFactory
  ) {}

  async handle(req: PayloadRequest): Promise<Response> {
    const validationResult = CancelByCollectionInputSchema.safeParse(req.routeParams);
    if (validationResult.error)
      return ServerResponse.validationError(validationResult.error.issues);

    const collectionSlug = isCollectionAvailable(
      validationResult.data.collection_slug,
      this.config.availableCollections
    );
    if (!collectionSlug)
      return ServerResponse.badRequest("Collection not available for translation");

    const runner = this.taskRunnerFactory.create(req.payload);
    const found = await runner.findByCollection(collectionSlug, { excludeCompleted: true });
    if (found.length === 0) return ServerResponse.noContent();

    const documentIds = [...new Set(found.map((row) => String(row.input.collectionId)))];
    const accessOf = await documentAccess(req.payload, collectionSlug, documentIds, req.user);
    const rows = found.filter((row) => accessOf(String(row.input.collectionId)) !== "hidden");

    // A job is cancellable only while none of its locales is in flight, so this excludes rather
    // than selects: one running locale protects the whole job.
    const running = new Set(rows.filter((row) => row.status === "running").map((row) => row.id));
    const queuedJobIds = [...new Set(rows.map((row) => row.id))].filter((id) => !running.has(id));
    if (queuedJobIds.length === 0) return ServerResponse.noContent();

    await runner.cancel(queuedJobIds);

    return ServerResponse.noContent();
  }
}
