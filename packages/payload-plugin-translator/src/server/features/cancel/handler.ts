import { GuardError, type PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";

import { jobRights } from "../../shared/index.js";
import type { TranslatorAccess } from "../../shared/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";

import type { CancelInput } from "./model.js";

export type CancelDeps = { access: TranslatorAccess; taskRunnerFactory: TaskRunnerFactory };

/** Cancels translation jobs by id; refused whole when the caller may not act on one of them. */
export class CancelHandler {
  constructor(private readonly deps: CancelDeps) {}

  handle = async ({ input, req, caller, system, principal }: PanelHandlerArgs<CancelInput>) => {
    const runner = this.deps.taskRunnerFactory.create(req.payload);
    const tasks = await runner.findByIds(input.ids);
    const allowed = await jobRights({
      req,
      caller,
      system,
      user: principal.user,
      access: this.deps.access,
      tasks,
      action: "cancel",
    });
    if (!tasks.every(allowed)) throw new GuardError(403, "Forbidden");

    await runner.cancel([...new Set(tasks.map((task) => task.id))]);
    return undefined;
  };
}
