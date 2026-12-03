import { GuardError, type PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";

import { jobRights } from "../../shared/index.js";
import type { TranslatorAccess } from "../../shared/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";

import type { RunInput } from "./model.js";

export type RunDeps = { access: TranslatorAccess; taskRunnerFactory: TaskRunnerFactory };

const notFound = () => new GuardError(404, "Queued task not found");

/** Runs a queued translation now, for a caller who may act on that job. */
export class RunTranslationHandler {
  constructor(private readonly deps: RunDeps) {}

  handle = async ({ input, req, caller, system, principal }: PanelHandlerArgs<RunInput>) => {
    const runner = this.deps.taskRunnerFactory.create(req.payload);
    const tasks = await runner.findByIds([input.id]);
    const allowed = await jobRights({
      req,
      caller,
      system,
      user: principal.user,
      access: this.deps.access,
      tasks,
      action: "run",
    });
    if (tasks.length === 0 || !tasks.every(allowed)) throw notFound();

    const result = await runner.run(input.id);
    if (result.success) return undefined;
    if (result.error === "already_running") {
      throw new GuardError(409, "Translation task is already in progress");
    }
    throw notFound();
  };
}
