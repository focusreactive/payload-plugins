import type { PayloadRequest } from "payload";

import { ServerResponse } from "../../shared/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";
import { jobDocumentAccess } from "../_lib/collection-utils.js";

import { RunInputSchema, type RunConfig } from "./model.js";

/**
 * Runs a translation task by ID
 */
export class RunTranslationHandler {
  private readonly config: RunConfig;
  private readonly taskRunnerFactory: TaskRunnerFactory;

  constructor(config: RunConfig, taskRunnerFactory: TaskRunnerFactory) {
    this.config = config;
    this.taskRunnerFactory = taskRunnerFactory;
  }

  async handle(req: PayloadRequest): Promise<Response> {
    const validationResult = RunInputSchema.safeParse(req.routeParams);
    if (validationResult.error)
      return ServerResponse.validationError(validationResult.error.issues);

    const { id } = validationResult.data;
    const runner = this.taskRunnerFactory.create(req.payload);
    const access = await jobDocumentAccess(runner, this.config.availableCollections, [id], req);
    if (access.get(id) !== "visible") return ServerResponse.notFound("Queued task not found");

    const result = await runner.run(id);

    if (!result.success) {
      if (result.error === "not_found" || result.error === "already_completed") {
        return ServerResponse.notFound("Queued task not found");
      }
      if (result.error === "already_running") {
        return ServerResponse.tooManyRequests("Translation task is already in progress");
      }
    }

    return ServerResponse.noContent();
  }
}
