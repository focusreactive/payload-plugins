import type { Payload } from "payload";

import type {
  AuthorisedHandle,
  AuthorisedWork,
  EnqueueAssignment,
  RequestScope,
  RunnerCapabilities,
  RunRef,
  RunResult,
  TaskEvent,
  TaskRunner,
  TaskRunnerContext,
} from "@focus-reactive/payload-plugin-translator/runner";

const NO_LOCALE = "";

function settled(run: RunRef, failed: unknown): TaskEvent {
  if (failed) return { state: "failed", error: failed };
  return run.targetLng === NO_LOCALE ? { state: "abandoned" } : { state: "delivered" };
}

export class QueueRunner implements TaskRunner {
  private readonly payload: Payload;
  private readonly report: TaskRunnerContext["report"];

  constructor(payload: Payload, report: TaskRunnerContext["report"]) {
    this.payload = payload;
    this.report = report;
  }

  async enqueue(tasks: AuthorisedWork[], scope?: RequestScope): Promise<EnqueueAssignment[]> {
    const assigned: EnqueueAssignment[] = tasks.map((work) => ({
      work,
      handle: `${work.document.kind}:${work.targetLng}`,
    }));
    for (const { work, handle } of assigned) {
      const run: RunRef = { handle, targetLng: work.targetLng };
      await this.report(this.payload, run, { state: "queued", work }, scope);
      await this.report(this.payload, run, settled(run, null), scope);
    }
    return assigned;
  }

  async stop(handles: AuthorisedHandle[]): Promise<void> {
    await this.report(
      this.payload,
      { handle: handles[0] ?? "", targetLng: NO_LOCALE },
      { state: "cancelled" }
    );
  }

  async run(handle: AuthorisedHandle): Promise<RunResult> {
    return handle ? { success: true } : { success: false, error: "not_found" };
  }

  async retry(handles: AuthorisedHandle[]): Promise<RunResult[]> {
    return handles.map((handle) =>
      handle ? { success: true } : { success: false, error: "not_found" }
    );
  }
}

export const queueCapabilities: RunnerCapabilities = { stop: true, run: true, retry: true };
