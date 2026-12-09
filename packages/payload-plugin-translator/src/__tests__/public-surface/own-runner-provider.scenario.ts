import type { Config, Payload } from "payload";

import type { TaskRunnerProvider } from "@focus-reactive/payload-plugin-translator";
import type {
  TaskRunner,
  TaskRunnerContext,
} from "@focus-reactive/payload-plugin-translator/runner";

import { assertTaskRunnerContract } from "@focus-reactive/payload-plugin-translator/testing";

import { QueueRunner, queueCapabilities } from "./own-runner.scenario.js";

export class Queue implements TaskRunnerProvider {
  readonly capabilities = queueCapabilities;

  create(payload: Payload, context: TaskRunnerContext): TaskRunner {
    return new QueueRunner(payload, context.report);
  }

  configure(): (config: Config) => Config {
    return (config) => config;
  }
}

export const asObject: TaskRunnerProvider = {
  capabilities: { stop: false, run: false },
  configure: () => (config) => config,
  create: (payload, { report }) => new QueueRunner(payload, report),
};

declare const payload: Payload;
export function conformance(): void {
  const provider = new Queue();
  assertTaskRunnerContract(
    "queue",
    (report) => provider.create(payload, { handler: async () => undefined, report }),
    provider
  );
}
