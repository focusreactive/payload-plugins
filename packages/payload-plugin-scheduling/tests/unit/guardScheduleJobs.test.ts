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

describe("guarding the schedule publish task", () => {
  it("fails at start when the task handler is not a function", () => {
    expect(() => guardScheduleJobs(payloadWith("./handler"), (() => ({})) as never, "q")).toThrow(
      "no handler function"
    );
  });
});
