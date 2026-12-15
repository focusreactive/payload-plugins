import { describe, expect, it } from "vitest";

import type { TaskRunner } from "../server/modules/task-runner/TaskRunner.interface.js";
import type { EnqueueAssignment } from "../server/modules/task-runner/types.js";
import type { AuthorisedHandle, AuthorisedWork } from "../server/shared/access/authorised.js";
import { handlesOf, isTerminal } from "./runReports.js";
import type { Reported } from "./runReports.types.js";
import { asHandle } from "./runnerWork.js";

type RetrySubject = {
  runner: () => TaskRunner;
  enqueued: (tasks: AuthorisedWork[]) => Promise<EnqueueAssignment[] | undefined>;
  reported: () => Reported[];
  work: () => AuthorisedWork[];
  stop: ((handles: AuthorisedHandle[]) => Promise<void> | undefined) | undefined;
};

export function assertRetryContract(subject: RetrySubject): void {
  const retry = (handles: AuthorisedHandle[]) => {
    return (subject.runner().retry as NonNullable<TaskRunner["retry"]>)(handles);
  };

  const queuedHandles = async (): Promise<AuthorisedHandle[] | undefined> => {
    const answer = await subject.enqueued(subject.work());
    return answer ? handlesOf(answer) : undefined;
  };

  describe("retry answers one result for each handle it is given", () => {
    it("answers as many results as handles, a repeated handle included", async (ctx) => {
      const handles = await queuedHandles();
      if (!handles?.[0]) return ctx.skip();

      const answers = await retry([handles[0], handles[0]]);

      expect(answers, "one result per handle, in the order given").toHaveLength(2);
    });

    it("answers in the order of the handles given", async (ctx) => {
      const spent = await queuedHandles();
      if (!spent?.[0] || !subject.stop) return ctx.skip();
      await subject.stop(spent);
      const live = await queuedHandles();
      if (!live?.[0]) return ctx.skip();

      expect(
        await retry([live[0], spent[0]]),
        "the caller reads each result as the answer for the handle at its place"
      ).toEqual([{ success: true }, { success: false, error: "not_found" }]);
    });

    it("answers a handle that no longer names anything with not_found", async (ctx) => {
      const handles = await queuedHandles();
      if (!handles?.[0] || !subject.stop) return ctx.skip();
      await subject.stop(handles);

      expect(await retry([asHandle(handles[0])])).toEqual([{ success: false, error: "not_found" }]);
    });
  });

  describe("retry puts a run back without executing it", () => {
    it("reports no terminal event for a queued run it is asked to retry", async (ctx) => {
      const handles = await queuedHandles();
      if (!handles) return ctx.skip();
      const before = subject.reported().length;

      await retry(handles);

      const executed = subject
        .reported()
        .slice(before)
        .filter(({ event }) => isTerminal(event));
      expect(executed, "retrying queues the run; it never runs or settles it").toEqual([]);
    });

    it("answers success again for a run that is already open, and reports no event", async (ctx) => {
      const handles = await queuedHandles();
      if (!handles) return ctx.skip();
      await retry(handles);
      const before = subject.reported().length;

      const again = await retry(handles);

      expect(again, "a second retry finds the run open, which is what was asked").toEqual(
        handles.map(() => ({ success: true }))
      );
      expect(subject.reported().slice(before), "an open run has nothing to report").toEqual([]);
    });
  });
}
