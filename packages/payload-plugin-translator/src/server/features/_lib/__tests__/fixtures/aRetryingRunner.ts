import { vi } from "vitest";

import type { TaskRunner } from "../../../../modules/task-runner/index.js";
import type { RunResult } from "../../../../modules/task-runner/types.js";
import type { RequestScope } from "../../../../shared/payload/RequestScope.shapes.js";

export const SUCCESS: RunResult = { success: true };

type Script = Record<string, RunResult>;

export function aRetryingRunner(options: { script?: Script; log?: string[]; throws?: Error } = {}) {
  const { script = {}, log, throws } = options;
  const scopesGiven: (RequestScope | undefined)[] = [];
  const retry = vi.fn(async (handles: readonly string[], scope?: RequestScope) => {
    log?.push("retry");
    scopesGiven.push(scope);
    if (throws) throw throws;
    return handles.map((handle) => script[handle] ?? SUCCESS);
  });
  const runner = {
    enqueue: vi.fn(async () => []),
    run: vi.fn(async (): Promise<RunResult> => SUCCESS),
    retry,
  } as unknown as TaskRunner & { retry: NonNullable<TaskRunner["retry"]> };
  return { runner, retry, scopesGiven };
}
