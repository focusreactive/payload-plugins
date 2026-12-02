import type { PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";

import { collectionOf, jobRights } from "../../shared/index.js";
import type { TranslatorAccess, TranslatorGuard } from "../../shared/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";

import type { CancelByCollectionInput } from "./model.js";

export type CancelByCollectionDeps = {
  access: TranslatorAccess;
  taskRunnerFactory: TaskRunnerFactory;
  guard: TranslatorGuard;
};

/** Cancels the collection's queued jobs the caller may act on; jobs in flight are left alone. */
export class CancelByCollectionHandler {
  constructor(private readonly deps: CancelByCollectionDeps) {}

  handle = async ({ input, req, caller, principal }: PanelHandlerArgs<CancelByCollectionInput>) => {
    const collectionSlug = collectionOf(this.deps.guard, input.collection_slug);
    const runner = this.deps.taskRunnerFactory.create(req.payload);
    const rows = await runner.findByCollection(collectionSlug, { excludeCompleted: true });
    const allowed = await jobRights({
      req,
      caller,
      user: principal.user,
      access: this.deps.access,
    });
    const answers = await Promise.all(rows.map(allowed));

    // One running locale protects the whole job, and so does one the caller may not act on.
    const protectedIds = new Set(
      rows.filter((row, index) => row.status === "running" || !answers[index]).map((row) => row.id)
    );
    const queuedJobIds = [...new Set(rows.map((row) => row.id))].filter(
      (id) => !protectedIds.has(id)
    );
    if (queuedJobIds.length > 0) await runner.cancel(queuedJobIds);
    return undefined;
  };
}
