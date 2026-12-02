import type { PayloadRequest } from "payload";

import { ServerResponse } from "../../shared/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";
import { jobDocumentAccess } from "../_lib/collection-utils.js";

import { CancelInputSchema, type CancelConfig } from "./model.js";

/**
 * Cancels and deletes translation tasks by IDs. Answers 204 whatever it skipped, so the answer says
 * nothing about the documents behind the ids.
 */
export class CancelHandler {
  private readonly config: CancelConfig;
  private readonly taskRunnerFactory: TaskRunnerFactory;

  constructor(config: CancelConfig, taskRunnerFactory: TaskRunnerFactory) {
    this.config = config;
    this.taskRunnerFactory = taskRunnerFactory;
  }

  async handle(req: PayloadRequest): Promise<Response> {
    const validationResult = CancelInputSchema.safeParse(await req.json?.());
    if (validationResult.error) {
      return ServerResponse.validationError(validationResult.error.issues);
    }

    const { ids } = validationResult.data;
    const runner = this.taskRunnerFactory.create(req.payload);
    const access = await jobDocumentAccess(runner, this.config.availableCollections, ids, req);
    const cancellable = ids.filter(
      (id) => access.get(id) === "visible" || access.get(id) === "orphaned"
    );
    if (cancellable.length > 0) await runner.cancel(cancellable);

    return ServerResponse.noContent();
  }
}
