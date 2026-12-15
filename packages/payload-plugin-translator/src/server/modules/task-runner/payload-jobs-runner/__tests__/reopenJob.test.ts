import { describe, expect, it } from "vitest";
import type { Payload, Where } from "payload";

import { JobReopenFailed } from "../store/errors/JobReopenFailed.js";
import { reopenJob } from "../store/reopenJob.js";
import { aJob, WORKFLOW } from "./fixtures/aJob.js";
import { aJobsCollection } from "./fixtures/aJobsCollection.js";

const own: Where = { workflowSlug: { equals: WORKFLOW } };
const handle = { id: "job-1", own };
const guarded = { onlyIfStopped: true };
const forms = [
  { name: "guarded", options: guarded },
  { name: "unguarded", options: {} },
];
function cancelled() {
  return aJob({ error: { cancelled: true } });
}

const byIdWhere: Where = { id: { equals: "job-1" } };
const guardedWhere: Where = {
  and: [own, byIdWhere, { hasError: { equals: true } }, { processing: { equals: false } }],
};
const unguardedWhere: Where = { and: [own, byIdWhere] };

export function acceptsARealPayload(payload: Payload) {
  return reopenJob(payload, handle);
}

describe("reopenJob", () => {
  describe.each(forms)("$name", ({ options }) => {
    it("reopens a stopped job with one write and no read", async () => {
      const fake = aJobsCollection({ jobs: [aJob()] });
      expect(await reopenJob(fake.jobs, handle, options)).toEqual({ answer: "reopened" });
      expect(fake.rows.get("job-1")).toMatchObject({
        hasError: false,
        processing: false,
        error: null,
        waitUntil: null,
      });
      expect(fake.updates).toHaveLength(1);
      expect(fake.finds).toHaveLength(0);
    });

    it("clears a parked wait and a failure left on a stopped job", async () => {
      const fake = aJobsCollection({
        jobs: [aJob({ waitUntil: "2027-01-01T00:00:00.000Z", error: { message: "boom" } })],
      });
      await reopenJob(fake.jobs, handle, options);
      expect(fake.rows.get("job-1")).toMatchObject({ waitUntil: null, error: null });
    });

    it("reopens a cancelled job with a second write", async () => {
      const afterFirst: unknown[] = [];
      const fake = aJobsCollection({
        jobs: [cancelled()],
        afterWrite: (number) => afterFirst.push([number, fake.rows.get("job-1")?.hasError]),
      });
      expect(await reopenJob(fake.jobs, handle, options)).toEqual({ answer: "reopened" });
      expect(afterFirst).toEqual([
        [1, true],
        [2, false],
      ]);
      expect(fake.updates).toHaveLength(2);
      expect(fake.rows.get("job-1")).toMatchObject({ hasError: false, processing: false });
    });

    it("still stopped after two writes: no third write and no read", async () => {
      const fake = aJobsCollection({
        jobs: [cancelled()],
        afterWrite: (number) =>
          number === 1 && fake.mutate("job-1", { error: { cancelled: true } }),
      });
      expect(await reopenJob(fake.jobs, handle, options)).toEqual({ answer: "still-stopped" });
      expect(fake.updates).toHaveLength(2);
      expect(fake.finds).toHaveLength(0);
    });

    it("a throw is not swallowed: the first write", async () => {
      const boom = new Error("first write");
      const fake = aJobsCollection({ jobs: [aJob()], failWrite: { 1: boom } });
      await expect(reopenJob(fake.jobs, handle, options)).rejects.toBe(boom);
      expect(fake.updates).toHaveLength(1);
      expect(fake.finds).toHaveLength(0);
    });

    it("a throw is not swallowed: the second write", async () => {
      const boom = new Error("second write");
      const fake = aJobsCollection({ jobs: [cancelled()], failWrite: { 2: boom } });
      await expect(reopenJob(fake.jobs, handle, options)).rejects.toBe(boom);
      expect(fake.updates).toHaveLength(2);
      expect(fake.finds).toHaveLength(0);
    });

    it("a write that reports an error throws: the first write", async () => {
      const fake = aJobsCollection({ jobs: [aJob()], failWrite: { 1: "errors" } });
      await expect(reopenJob(fake.jobs, handle, options)).rejects.toBeInstanceOf(JobReopenFailed);
      expect(fake.updates).toHaveLength(1);
      expect(fake.finds).toHaveLength(0);
    });

    it("a write that reports an error throws: the second write", async () => {
      const fake = aJobsCollection({ jobs: [cancelled()], failWrite: { 2: "errors" } });
      await expect(reopenJob(fake.jobs, handle, options)).rejects.toBeInstanceOf(JobReopenFailed);
      expect(fake.updates).toHaveLength(2);
      expect(fake.finds).toHaveLength(0);
    });

    it("gone: a job that does not exist, and one outside own, which is not written", async () => {
      const missing = aJobsCollection({ jobs: [] });
      expect(await reopenJob(missing.jobs, handle, options)).toEqual({ answer: "gone" });
      expect(missing.finds).toHaveLength("onlyIfStopped" in options ? 1 : 0);

      const foreign = aJobsCollection({ jobs: [aJob({ workflowSlug: "other" })] });
      const before = structuredClone(foreign.rows.get("job-1"));
      expect(await reopenJob(foreign.jobs, handle, options)).toEqual({ answer: "gone" });
      expect(foreign.rows.get("job-1")).toEqual(before);
    });
  });

  it("guards both writes", async () => {
    const fake = aJobsCollection({ jobs: [cancelled()] });
    await reopenJob(fake.jobs, handle, guarded);
    expect(fake.updates.map((call) => call.where)).toEqual([guardedWhere, guardedWhere]);
  });

  it("unguarded writes by id only", async () => {
    const fake = aJobsCollection({ jobs: [cancelled()] });
    await reopenJob(fake.jobs, handle);
    expect(fake.updates.map((call) => call.where)).toEqual([unguardedWhere, unguardedWhere]);
  });

  it("a claimed job is left alone", async () => {
    const fake = aJobsCollection({ jobs: [aJob({ processing: true })] });
    const before = structuredClone(fake.rows.get("job-1"));
    const result = await reopenJob(fake.jobs, handle, guarded);
    expect(result).toMatchObject({ answer: "moved", job: { processing: true } });
    expect(fake.updates).toHaveLength(1);
    expect(fake.finds).toHaveLength(1);
    expect(fake.rows.get("job-1")).toEqual(before);
  });

  it("an open job is left alone", async () => {
    const fake = aJobsCollection({ jobs: [aJob({ hasError: false })] });
    const before = structuredClone(fake.rows.get("job-1"));
    const result = await reopenJob(fake.jobs, handle, guarded);
    expect(result).toMatchObject({ answer: "moved", job: { hasError: false, processing: false } });
    expect(fake.updates).toHaveLength(1);
    expect(fake.finds).toHaveLength(1);
    expect(fake.rows.get("job-1")).toEqual(before);
  });

  it("a completed job is left alone", async () => {
    const completedAt = "2026-12-14T11:00:00.000Z";
    const fake = aJobsCollection({ jobs: [aJob({ hasError: false, completedAt })] });
    const before = structuredClone(fake.rows.get("job-1"));
    const result = await reopenJob(fake.jobs, handle, guarded);
    expect(result).toMatchObject({ answer: "moved", job: { completedAt } });
    expect(fake.rows.get("job-1")).toEqual(before);
  });

  it("the re-read counts a completed row as moved even when its flags read stopped", async () => {
    const completedAt = "2026-12-14T11:00:00.000Z";
    const fake = aJobsCollection({
      jobs: [aJob({ processing: true })],
      afterWrite: () => fake.mutate("job-1", { processing: false, completedAt }),
    });
    expect(await reopenJob(fake.jobs, handle, guarded)).toMatchObject({
      answer: "moved",
      job: { completedAt },
    });
    expect(fake.updates).toHaveLength(1);
  });

  it("gone: a job deleted between the two writes", async () => {
    const fake = aJobsCollection({
      jobs: [cancelled()],
      afterWrite: (number) => number === 1 && fake.rows.delete("job-1"),
    });
    expect(await reopenJob(fake.jobs, handle, guarded)).toEqual({ answer: "gone" });
    expect(fake.updates).toHaveLength(2);
    expect(fake.finds).toHaveLength(1);
  });

  it.each([
    { name: "open", change: { hasError: false } },
    { name: "claimed", change: { processing: true } },
  ])("changed between the two writes: $name", async ({ change }) => {
    const fake = aJobsCollection({
      jobs: [cancelled()],
      afterWrite: (number) => number === 1 && fake.mutate("job-1", change),
    });
    const result = await reopenJob(fake.jobs, handle, guarded);
    expect(result).toMatchObject({ answer: "moved", job: change });
    expect(fake.updates).toHaveLength(2);
    expect(fake.finds).toHaveLength(1);
  });

  it("still stopped after a missed write: no further write", async () => {
    const fake = aJobsCollection({
      jobs: [aJob({ processing: true })],
      afterWrite: () => fake.mutate("job-1", { processing: false }),
    });
    expect(await reopenJob(fake.jobs, handle, guarded)).toEqual({ answer: "still-stopped" });
    expect(fake.updates).toHaveLength(1);
    expect(fake.finds).toHaveLength(1);
  });

  it("unguarded form resets a claim", async () => {
    const fake = aJobsCollection({ jobs: [aJob({ processing: true })] });
    expect(await reopenJob(fake.jobs, handle)).toEqual({ answer: "reopened" });
    expect(fake.rows.get("job-1")?.processing).toBe(false);
  });

  it("a throw is not swallowed: the re-read", async () => {
    const boom = new Error("re-read");
    const fake = aJobsCollection({ jobs: [aJob({ processing: true })], failFind: boom });
    await expect(reopenJob(fake.jobs, handle, guarded)).rejects.toBe(boom);
    expect(fake.updates).toHaveLength(1);
  });

  it("residual: a claim inside the write is not seen, and the write undoes it", async () => {
    const claimedAt = "2026-12-15T00:00:00.000Z";
    const fake = aJobsCollection({
      jobs: [aJob()],
      betweenReadAndWrite: () => fake.mutate("job-1", { processing: true, updatedAt: claimedAt }),
    });
    expect(await reopenJob(fake.jobs, handle, guarded)).toEqual({ answer: "reopened" });
    expect(fake.updates).toHaveLength(1);
    expect(fake.rows.get("job-1")).toMatchObject({
      processing: false,
      updatedAt: aJob().updatedAt,
    });
  });
});
