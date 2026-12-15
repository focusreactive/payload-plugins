import { describe, expect, it, vi } from "vitest";
import type { Payload } from "payload";

import { retryJobs } from "../retryJobs.js";
import { aJob, WORKFLOW, type FakeJob } from "./fixtures/aJob.js";
import { aJobsCollection } from "./fixtures/aJobsCollection.js";

const forHandle = (handle: string, over: Partial<FakeJob> = {}): FakeJob => {
  return aJob({ id: `job-${handle}`, input: { handle, locales: ["de"] }, ...over });
};

function world(options: Parameters<typeof aJobsCollection>[0]) {
  const fake = aJobsCollection(options);
  const logged = vi.fn();
  const execution = { run: vi.fn(), runByID: vi.fn() };
  const payload = {
    find: fake.jobs.find,
    update: fake.jobs.update,
    jobs: execution,
    logger: { error: logged },
  } as unknown as Payload;
  return { fake, payload, logged, execution };
}

const OK = { success: true };
const COULD_NOT = { success: false, error: "could_not_retry" };

const cancelledJob = (handle: string) => {
  return forHandle(handle, { error: { cancelled: true } });
};

describe("retryJobs", () => {
  it("answers each handle with one result, in the order asked", async () => {
    const { fake, payload } = world({
      jobs: [
        forHandle("stopped"),
        cancelledJob("cancelled"),
        forHandle("open", { hasError: false }),
        forHandle("running", { processing: true }),
        forHandle("done", { completedAt: "2026-12-14T11:00:00.000Z", hasError: false }),
      ],
    });
    const asked = ["done", "stopped", "ghost", "running", "cancelled", "open"];

    expect(await retryJobs(payload, WORKFLOW, asked)).toEqual([
      { success: false, error: "already_completed" },
      OK,
      { success: false, error: "not_found" },
      { success: false, error: "already_running" },
      OK,
      OK,
    ]);
    expect(fake.updates).toHaveLength(3);
  });

  it("writes only a stopped job", async () => {
    const { fake, payload } = world({
      jobs: [
        forHandle("open", { hasError: false }),
        forHandle("running", { processing: true }),
        forHandle("done", { completedAt: "2026-12-14T11:00:00.000Z", hasError: false }),
      ],
    });

    await retryJobs(payload, WORKFLOW, ["open", "running", "done", "ghost"]);

    expect(fake.updates).toHaveLength(0);
  });

  it("never executes a job", async () => {
    const { payload, execution } = world({ jobs: [forHandle("a"), cancelledJob("b")] });

    await retryJobs(payload, WORKFLOW, ["a", "b", "ghost"]);

    expect(execution.run).not.toHaveBeenCalled();
    expect(execution.runByID).not.toHaveBeenCalled();
  });

  describe("a job changed between the read and the write", () => {
    it("stopped again: answers could not retry", async () => {
      const { fake, payload } = world({
        jobs: [forHandle("a")],
        afterFind: (number) => number === 1 && fake.mutate("job-a", { processing: true }),
        afterWrite: (number) => number === 1 && fake.mutate("job-a", { processing: false }),
      });

      expect(await retryJobs(payload, WORKFLOW, ["a"])).toEqual([
        { success: false, error: "could_not_retry" },
      ]);
    });

    it("deleted: answers not found", async () => {
      const { fake, payload } = world({
        jobs: [forHandle("a")],
        afterFind: (number) => number === 1 && fake.rows.delete("job-a"),
      });

      expect(await retryJobs(payload, WORKFLOW, ["a"])).toEqual([
        { success: false, error: "not_found" },
      ]);
    });

    it("opened by another actor: answers success and adds no write", async () => {
      const { fake, payload } = world({
        jobs: [forHandle("a")],
        afterFind: (number) => number === 1 && fake.mutate("job-a", { hasError: false }),
      });

      expect(await retryJobs(payload, WORKFLOW, ["a"])).toEqual([OK]);
      expect(fake.rows.get("job-a")).toMatchObject({ hasError: false });
    });

    it("claimed: answers already running and leaves the claim intact", async () => {
      const { fake, payload } = world({
        jobs: [forHandle("a")],
        afterFind: (number) => number === 1 && fake.mutate("job-a", { processing: true }),
      });

      expect(await retryJobs(payload, WORKFLOW, ["a"])).toEqual([
        { success: false, error: "already_running" },
      ]);
      expect(fake.rows.get("job-a")).toMatchObject({ processing: true, hasError: true });
    });
  });

  it("guards both writes of a cancelled job", async () => {
    const { fake, payload } = world({ jobs: [cancelledJob("a")] });

    await retryJobs(payload, WORKFLOW, ["a"]);

    expect(fake.updates).toHaveLength(2);
    for (const { where } of fake.updates) {
      const text = JSON.stringify(where);
      expect(text).toContain('"hasError":{"equals":true}');
      expect(text).toContain('"processing":{"equals":false}');
    }
  });

  it("a second call answers success, and writes nothing", async () => {
    const { fake, payload } = world({ jobs: [forHandle("a"), forHandle("b")] });
    await retryJobs(payload, WORKFLOW, ["a", "b"]);
    const written = fake.updates.length;

    expect(await retryJobs(payload, WORKFLOW, ["a", "b"])).toEqual([OK, OK]);
    expect(fake.updates).toHaveLength(written);
  });

  it("a duplicated handle is written once and answered the same at both places", async () => {
    const { fake, payload } = world({ jobs: [forHandle("a")] });

    expect(await retryJobs(payload, WORKFLOW, ["a", "a"])).toEqual([OK, OK]);
    expect(fake.updates).toHaveLength(1);
  });

  describe("a failure is an answer", () => {
    it("a throw on one handle's write: that handle could not be put back, the others are answered", async () => {
      const { payload, logged } = world({
        jobs: [forHandle("a"), forHandle("b"), forHandle("c")],
        failWrite: { 2: new Error("boom") },
      });

      const answers = await retryJobs(payload, WORKFLOW, ["a", "b", "c"]);

      expect(answers.filter((answer) => !answer.success)).toEqual([
        { success: false, error: "could_not_retry" },
      ]);
      expect(answers.filter((answer) => answer.success)).toHaveLength(2);
      expect(logged).toHaveBeenCalledTimes(1);
      expect(logged.mock.calls[0]?.[0]).toMatchObject({ handle: "b" });
    });

    it("a write that answers errors: could not retry", async () => {
      const { payload } = world({ jobs: [forHandle("a")], failWrite: { 1: "errors" } });

      expect(await retryJobs(payload, WORKFLOW, ["a"])).toEqual([
        { success: false, error: "could_not_retry" },
      ]);
    });

    it("a throw while reading a chunk: each handle of it could not be put back, other chunks are answered", async () => {
      const handles = Array.from({ length: 150 }, (_, at) => `h${at}`);
      const { payload } = world({
        jobs: handles.map((handle) => forHandle(handle, { hasError: false })),
        failFindOn: { 2: new Error("read") },
      });

      const answers = await retryJobs(payload, WORKFLOW, handles);

      expect(answers.slice(0, 100)).toEqual(new Array(100).fill(OK));
      expect(answers.slice(100)).toEqual(
        new Array(50).fill({ success: false, error: "could_not_retry" })
      );
    });
  });

  it("reads in chunks of at most 100 handles", async () => {
    const handles = Array.from({ length: 250 }, (_, at) => `h${at}`);
    const { fake, payload } = world({ jobs: [] });

    await retryJobs(payload, WORKFLOW, handles);

    expect(fake.finds).toHaveLength(3);
    const sizes = fake.finds.map(({ where }) => {
      const found = JSON.stringify(where).match(/"in":\[(.*?)\]/u);
      return found?.[1]?.split(",").length;
    });
    expect(sizes).toEqual([100, 100, 50]);
  });

  it("writes at most ten at a time, and reaches ten", async () => {
    const handles = Array.from({ length: 25 }, (_, at) => `h${at}`);
    const { fake, payload } = world({ jobs: handles.map((handle) => forHandle(handle)) });

    const answers = await retryJobs(payload, WORKFLOW, handles);

    expect(answers).toEqual(new Array(25).fill(OK));
    expect(fake.mostWritesInFlight()).toBe(10);
  });

  it("leaves another workflow's job alone, though it carries the asked handle", async () => {
    const { fake, payload } = world({
      jobs: [forHandle("a", { workflowSlug: "someone_elses" })],
    });

    expect(await retryJobs(payload, WORKFLOW, ["a"])).toEqual([
      { success: false, error: "not_found" },
    ]);
    expect(fake.updates).toHaveLength(0);
    expect(JSON.stringify(fake.finds[0]?.where)).toContain(
      `"workflowSlug":{"equals":"${WORKFLOW}"}`
    );
  });

  describe("the caller's transaction", () => {
    it("joins the caller's transaction on every read and write, the second write of a cancelled job and the read-back included", async () => {
      const { fake, payload } = world({
        jobs: [forHandle("stopped"), cancelledJob("cancelled"), forHandle("claimed")],
        afterFind: (number) => number === 1 && fake.mutate("job-claimed", { processing: true }),
      });

      await retryJobs(payload, WORKFLOW, ["stopped", "cancelled", "claimed"], { transactionID: 7 });

      expect(fake.finds.length + fake.updates.length).toBeGreaterThanOrEqual(5);
      for (const call of [...fake.finds, ...fake.updates]) {
        expect(call.req).toEqual({ transactionID: 7 });
      }
    });

    it("writes one job at a time", async () => {
      const handles = Array.from({ length: 25 }, (_, at) => `h${at}`);
      const { fake, payload } = world({ jobs: handles.map((handle) => forHandle(handle)) });

      const answers = await retryJobs(payload, WORKFLOW, handles, { transactionID: 7 });

      expect(answers).toEqual(new Array(25).fill(OK));
      expect(fake.mostWritesInFlight()).toBe(1);
    });

    it("stops at the first job it could not put back, so nothing rides the dropped transaction", async () => {
      const { fake, payload } = world({
        jobs: ["a", "b", "c", "d"].map((handle) => forHandle(handle)),
        failWrite: { 2: new Error("boom") },
        aThrowDropsTheTransaction: true,
      });

      const answers = await retryJobs(payload, WORKFLOW, ["a", "b", "c", "d"], {
        transactionID: 7,
      });

      expect(answers).toEqual([OK, COULD_NOT, COULD_NOT, COULD_NOT]);
      expect(fake.updates).toHaveLength(2);
      expect(fake.callsOnADroppedTransaction()).toBe(0);
    });

    it("stops at a failed read too, and reads no later chunk", async () => {
      const handles = Array.from({ length: 150 }, (_, at) => `h${at}`);
      const { fake, payload } = world({
        jobs: handles.map((handle) => forHandle(handle)),
        failFindOn: { 1: new Error("read") },
        aThrowDropsTheTransaction: true,
      });

      const answers = await retryJobs(payload, WORKFLOW, handles, { transactionID: 7 });

      expect(answers).toEqual(new Array(150).fill(COULD_NOT));
      expect(fake.finds).toHaveLength(1);
      expect(fake.callsOnADroppedTransaction()).toBe(0);
    });

    it("carries no transaction when none was given", async () => {
      const { fake, payload } = world({ jobs: [cancelledJob("a")] });

      await retryJobs(payload, WORKFLOW, ["a"]);

      for (const call of [...fake.finds, ...fake.updates]) {
        expect(call.req?.transactionID).toBeUndefined();
      }
    });
  });
});
