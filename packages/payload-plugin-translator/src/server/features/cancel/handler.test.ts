import { describe, it, expect } from "vitest";

import { CancelHandler } from "./handler.js";
import type { Task } from "../../modules/task-runner/index.js";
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

const cancel = (
  tasks: Task[],
  ids: string[],
  access: TranslatorAccess,
  caller = callerUpdating("doc-1", "doc-2")
) => {
  const runner = runnerWith(tasks);
  const response = respond(() =>
    new CancelHandler({ access, taskRunnerFactory: { create: () => runner } }).handle(
      panelArgs({ input: { ids }, caller: caller as never, system: everyDocumentExists as never })
    )
  );
  return { runner, response };
};

describe("who may cancel translation jobs", () => {
  it("cancels the caller's own jobs, each job once however many locales it has", async () => {
    const { runner, response } = cancel(
      [task(), task({ input: { ...task().input, targetLng: "fr" } })],
      ["job-1"],
      accessWith()
    );

    expect((await response).status).toBe(204);
    expect(runner.cancel).toHaveBeenCalledWith(["job-1"]);
  });

  it("refuses the whole request when one job belongs to another user", async () => {
    const { runner, response } = cancel(
      [task(), task({ id: "job-2", requester: OTHER_USER, documentId: "doc-2" })],
      ["job-1", "job-2"],
      accessWith()
    );

    expect((await response).status).toBe(403);
    expect(runner.cancel).not.toHaveBeenCalled();
  });

  it("cancels another user's job for a caller who manages jobs", async () => {
    const { runner, response } = cancel(
      [task({ requester: OTHER_USER })],
      ["job-1"],
      accessWith({ manageJobs: allow })
    );

    expect((await response).status).toBe(204);
    expect(runner.cancel).toHaveBeenCalledWith(["job-1"]);
  });

  it("refuses a job on a document the caller cannot edit", async () => {
    const { runner, response } = cancel(
      [task()],
      ["job-1"],
      accessWith({ manageJobs: allow }),
      callerUpdating()
    );

    expect((await response).status).toBe(403);
    expect(runner.cancel).not.toHaveBeenCalled();
  });
});
