import { describe, it, expect, vi } from "vitest";

import { RunTranslationHandler } from "./handler.js";
import type { TaskRunner } from "../../modules/task-runner/index.js";
import type { TranslatorAccess } from "../../shared/index.js";
import { panelArgs, respond } from "../_lib/__tests__/panelHarness.js";
import {
  OTHER_USER,
  accessWith,
  allow,
  callerUpdating,
  everyDocumentExists,
  runnerWith,
  task,
} from "../_lib/__tests__/jobFixtures.js";

const run = (runner: TaskRunner, access: TranslatorAccess, caller = callerUpdating("doc-1")) =>
  respond(() =>
    new RunTranslationHandler({ access, taskRunnerFactory: { create: () => runner } }).handle(
      panelArgs({
        input: { id: "job-1" },
        caller: caller as never,
        system: everyDocumentExists as never,
      })
    )
  );

describe("who may run a queued translation now", () => {
  it("runs the caller's own job on a document they can edit", async () => {
    const runner = runnerWith([task()]);

    const res = await run(runner, accessWith());

    expect(res.status).toBe(204);
    expect(runner.run).toHaveBeenCalledWith("job-1");
  });

  it("does not run another user's job without the job-management capability", async () => {
    const runner = runnerWith([task({ requester: OTHER_USER })]);

    const res = await run(runner, accessWith());

    expect(res.status).toBe(404);
    expect(runner.run).not.toHaveBeenCalled();
  });

  it("runs another user's job for a caller who manages jobs", async () => {
    const runner = runnerWith([task({ requester: OTHER_USER })]);

    const res = await run(runner, accessWith({ manageJobs: allow }));

    expect(res.status).toBe(204);
  });

  it("does not run a job on a document the caller cannot edit, even their own", async () => {
    const runner = runnerWith([task()]);

    const res = await run(runner, accessWith({ manageJobs: allow }), callerUpdating());

    expect(res.status).toBe(404);
    expect(runner.run).not.toHaveBeenCalled();
  });

  it("does not run a job that names no requester", async () => {
    const runner = runnerWith([task({ requester: null })]);

    const res = await run(runner, accessWith());

    expect(res.status).toBe(404);
  });

  it("answers not found for an unknown job", async () => {
    const res = await run(runnerWith([]), accessWith());

    expect(res.status).toBe(404);
  });

  it("answers conflict when the job is already running", async () => {
    const runner = runnerWith([task()]);
    vi.mocked(runner.run).mockResolvedValue({
      success: false,
      error: "already_running",
    });

    const res = await run(runner, accessWith());

    expect(res.status).toBe(409);
  });
});
