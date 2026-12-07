import type { PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";

import { collectionOf, jobRights } from "../../shared/index.js";
import type { TranslatorAccess, TranslatorGuard } from "../../shared/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";
import { cancellableRows } from "../_lib/bulkCancel.js";

import type { CancelByCollectionInput } from "./model.js";

export type CancelByCollectionDeps = {
  access: TranslatorAccess;
  taskRunnerFactory: TaskRunnerFactory;
  guard: TranslatorGuard;
};

export class CancelByCollectionHandler {
  constructor(private readonly deps: CancelByCollectionDeps) {}

  handle = async ({
    input,
    req,
    caller,
    system,
    principal,
  }: PanelHandlerArgs<CancelByCollectionInput>) => {
    const collectionSlug = collectionOf(this.deps.guard, input.collection_slug);
    const runner = this.deps.taskRunnerFactory.create(req.payload);
    const rows = await runner.findByCollection(collectionSlug, { excludeCompleted: true });
    const allowed = await jobRights({
      req,
      caller,
      system,
      user: principal.user,
      access: this.deps.access,
      tasks: rows,
      action: "cancel",
    });

    const cancellable = cancellableRows(rows, allowed);
    if (cancellable.length === 0) return undefined;

    await runner.cancel([...new Set(cancellable.map((row) => row.id))]);
    return { data: { cancelled: cancellable.length } };
  };
}
