import type { PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";

import { collectionOf, parseInput } from "../../shared/index.js";
import type { TranslatorGuard } from "../../shared/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";

import {
  GetDocumentStatusInputSchema,
  latestTaskPerTargetLocale,
  taskToJobStatusOutput,
} from "./model.js";

export type GetDocumentStatusDeps = {
  taskRunnerFactory: TaskRunnerFactory;
  guard: TranslatorGuard;
};

/** The latest translation job per target locale of one document the caller can read. */
export class GetDocumentStatusHandler {
  constructor(private readonly deps: GetDocumentStatusDeps) {}

  handle = async ({ params, req, caller }: PanelHandlerArgs<undefined>) => {
    const { collection_slug, collection_id } = parseInput(GetDocumentStatusInputSchema, params);
    const collection = collectionOf(this.deps.guard, collection_slug);
    if (!(await caller.can("read", { collection, id: collection_id }))) return { data: [] };

    const runner = this.deps.taskRunnerFactory.create(req.payload);
    const tasks = await runner.findByCollection(collection, { documentIds: [collection_id] });
    return { data: latestTaskPerTargetLocale(tasks).map(taskToJobStatusOutput) };
  };
}
