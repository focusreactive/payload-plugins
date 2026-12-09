import type { Payload } from "payload";
import { describe, expect, it } from "vitest";

import { SCHEDULE_PUBLISH_TASK } from "../../src/constants";
import { guardScheduleJobs } from "../../src/utils/guardScheduleJobs";

const payloadWith = (handler: unknown) =>
  ({
    config: { jobs: { tasks: [{ slug: SCHEDULE_PUBLISH_TASK, handler }] } },
    jobs: { queue: async () => undefined },
    collections: {},
  }) as unknown as Payload;

const handler = async () => ({ output: {} });

describe("guarding the schedule publish task", () => {
  it("fails at start when the task handler is not a function", () => {
    expect(() => guardScheduleJobs(payloadWith("./handler"), (() => ({})) as never, "q")).toThrow(
      "no handler function"
    );
  });

  it("wraps a task handler that is a function", () => {
    const payload = payloadWith(handler);

    guardScheduleJobs(payload, (() => ({})) as never, "q");

    expect(payload.config.jobs.tasks?.[0]?.handler).not.toBe(handler);
  });
});
