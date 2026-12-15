import type { Payload } from "payload";

import type { TaskRunner } from "../../../server/modules/task-runner/TaskRunner.interface.js";
import type { TaskRunnerProvider } from "../../../server/modules/task-runner/TaskRunnerProvider.interface.js";
import type { EnqueueAssignment, RunResult } from "../../../server/modules/task-runner/types.js";
import { assertTaskRunnerContract } from "../../TaskRunner.invariants.js";

const acceptsOnly = (report: Parameters<TaskRunnerProvider["create"]>[1]["report"]): TaskRunner => {
  return {
    async enqueue(tasks) {
      const assigned: EnqueueAssignment[] = tasks.map((work, index) => ({
        work,
        handle: `run-${index}`,
      }));
      for (const { work, handle } of assigned) {
        await report(
          {} as Payload,
          { handle, targetLng: work.targetLng },
          { state: "queued", work }
        );
        await report({} as Payload, { handle, targetLng: work.targetLng }, { state: "delivered" });
      }
      return assigned;
    },
  };
};

const providerDeclaring = (capabilities: TaskRunnerProvider["capabilities"]) => ({ capabilities });

assertTaskRunnerContract(
  "an honest runner",
  (report) => acceptsOnly(report),
  providerDeclaring({})
);

assertTaskRunnerContract(
  "a runner that declares stop it does not implement",
  (report) => acceptsOnly(report),
  providerDeclaring({ stop: true })
);

assertTaskRunnerContract(
  "a runner that declares run it does not implement",
  (report) => acceptsOnly(report),
  providerDeclaring({ run: true })
);

type Retrying = "honestly" | "succeeds for a spent handle" | "one result short" | "in reverse";

const retryingRunner = (
  report: Parameters<TaskRunnerProvider["create"]>[1]["report"],
  how: { answers: Retrying; executes?: boolean }
): TaskRunner => {
  const known = new Map<string, string[]>();
  let enqueued = 0;

  const resultFor = (handle: string): RunResult => {
    if (how.answers === "succeeds for a spent handle" || known.has(handle)) {
      return { success: true };
    }
    return { success: false, error: "not_found" };
  };

  return {
    async enqueue(tasks) {
      enqueued += 1;
      const fresh = `run-${enqueued}`;
      const assigned: EnqueueAssignment[] = tasks.map((work) => ({ work, handle: fresh }));
      known.set(
        fresh,
        tasks.map((work) => work.targetLng)
      );
      for (const { work, handle } of assigned) {
        await report(
          {} as Payload,
          { handle, targetLng: work.targetLng },
          { state: "queued", work }
        );
      }
      return assigned;
    },
    async stop(handles) {
      for (const handle of handles) {
        for (const targetLng of known.get(handle) ?? []) {
          await report({} as Payload, { handle, targetLng }, { state: "cancelled" });
        }
        known.delete(handle);
      }
    },
    async retry(handles) {
      if (how.executes) {
        const run = { handle: handles[0] ?? "", targetLng: "de" };
        await report({} as Payload, run, { state: "delivered" });
      }
      const results = handles.map(resultFor);
      if (how.answers === "in reverse") return results.reverse();
      return how.answers === "one result short" ? results.slice(1) : results;
    },
  };
};

const withRetry = { stop: true, retry: true };

assertTaskRunnerContract(
  "an honest retrying runner",
  (report) => retryingRunner(report, { answers: "honestly" }),
  providerDeclaring(withRetry)
);

assertTaskRunnerContract(
  "a runner that declares retry it does not implement",
  (report) => acceptsOnly(report),
  providerDeclaring({ retry: true })
);

assertTaskRunnerContract(
  "a runner that implements retry and declares nothing",
  (report) => retryingRunner(report, { answers: "honestly" }),
  providerDeclaring({ stop: true })
);

assertTaskRunnerContract(
  "a runner that answers the wrong number of results",
  (report) => retryingRunner(report, { answers: "one result short" }),
  providerDeclaring(withRetry)
);

assertTaskRunnerContract(
  "a runner that executes while it retries",
  (report) => retryingRunner(report, { answers: "honestly", executes: true }),
  providerDeclaring(withRetry)
);

assertTaskRunnerContract(
  "a runner that answers success for a spent handle",
  (report) => retryingRunner(report, { answers: "succeeds for a spent handle" }),
  providerDeclaring(withRetry)
);

assertTaskRunnerContract(
  "a runner that answers in reverse order",
  (report) => retryingRunner(report, { answers: "in reverse" }),
  providerDeclaring(withRetry)
);
