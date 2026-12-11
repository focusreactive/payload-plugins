import type { Payload } from "payload";

import type { TaskRunner } from "../../../server/modules/task-runner/TaskRunner.interface.js";
import type { TaskRunnerProvider } from "../../../server/modules/task-runner/TaskRunnerProvider.interface.js";
import type { EnqueueAssignment } from "../../../server/modules/task-runner/types.js";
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
