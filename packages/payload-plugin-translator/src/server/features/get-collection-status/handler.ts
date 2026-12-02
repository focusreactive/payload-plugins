import type { PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";

import { collectionOf, parseInput } from "../../shared/index.js";
import type { TranslatorGuard } from "../../shared/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";
import { visibleIds } from "../_lib/collection-utils.js";

import { GetCollectionStatusInputSchema } from "./model.js";
import type { GetCollectionStatusOutput } from "./model.js";

export type GetCollectionStatusDeps = {
  taskRunnerFactory: TaskRunnerFactory;
  failedWindowMs: number;
  guard: TranslatorGuard;
};

/** What a collection is doing: runs in flight, plus failures inside the configured window. */
export class GetCollectionStatusHandler {
  constructor(private readonly deps: GetCollectionStatusDeps) {}

  handle = async ({
    params,
    req,
    caller,
  }: PanelHandlerArgs<undefined>): Promise<{ data: GetCollectionStatusOutput }> => {
    const { collection_slug } = parseInput(GetCollectionStatusInputSchema, params);
    const collection = collectionOf(this.deps.guard, collection_slug);
    const { failedWindowMs } = this.deps;

    const runner = this.deps.taskRunnerFactory.create(req.payload);
    const tasks = await runner.findByCollection(collection, {
      excludeCompleted: true,
      excludeGivenUpBefore: new Date(Date.now() - failedWindowMs),
    });
    const visible = await visibleIds(
      caller,
      collection,
      tasks.map((task) => String(task.input.collectionId))
    );

    return {
      data: {
        failed_window_ms: failedWindowMs,
        docs: tasks
          .filter((task) => visible.has(String(task.input.collectionId)))
          .map((task) => ({
            id: task.id,
            status: task.status,
            collection_id: String(task.input.collectionId),
            target_lng: task.input.targetLng,
          })),
      },
    };
  };
}
