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
import { assertTaskRunnerContract } from "@focus-reactive/payload-plugin-translator/testing";

function assignmentOf(work: AuthorisedWork, handle: string): EnqueueAssignment {
  return {
    collectionSlug: work.collectionSlug,
    collectionId: work.collectionId,
    sourceLng: work.sourceLng,
    targetLng: work.targetLng,
    handle,
  };
}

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
    const assigned = tasks.map((work) =>
      assignmentOf(work, `${work.collectionId}:${work.targetLng}`)
    );
    for (const each of assigned) {
      const run: RunRef = { handle: each.handle, targetLng: each.targetLng };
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
}

export const queueCapabilities: RunnerCapabilities = { stop: true, run: true };

declare const payload: Payload;
export function conformance(): void {
  assertTaskRunnerContract(
    "queue",
    (report) => new QueueRunner(payload, report),
    queueCapabilities
  );
}
