import type { PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";

import { collectionOf, jobRights, parseInput } from "../../shared/index.js";
import type { TranslatorAccess, TranslatorGuard } from "../../shared/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";

import {
  GetDocumentStatusInputSchema,
  latestTaskPerTargetLocale,
  taskToJobStatusOutput,
} from "./model.js";

export type GetDocumentStatusDeps = {
  access: TranslatorAccess;
  taskRunnerFactory: TaskRunnerFactory;
  guard: TranslatorGuard;
};

export class GetDocumentStatusHandler {
  constructor(private readonly deps: GetDocumentStatusDeps) {}

  handle = async ({ params, req, caller, system, principal }: PanelHandlerArgs<undefined>) => {
    const { collection_slug, collection_id } = parseInput(GetDocumentStatusInputSchema, params);
    const collection = collectionOf(this.deps.guard, collection_slug);
    if (!(await caller.can("read", { collection, id: collection_id }))) return { data: [] };

    const runner = this.deps.taskRunnerFactory.create(req.payload);
    const tasks = latestTaskPerTargetLocale(
      await runner.findByCollection(collection, { documentIds: [collection_id] })
    );
    const manageable = await jobRights({
      req,
      caller,
      system,
      user: principal.user,
      access: this.deps.access,
      tasks,
      // The run rule is the stricter one, so a row never offers a run or a cancel the server refuses.
      action: "run",
    });
    return {
      data: tasks.map((task) => ({ ...taskToJobStatusOutput(task), can_manage: manageable(task) })),
    };
  };
}
