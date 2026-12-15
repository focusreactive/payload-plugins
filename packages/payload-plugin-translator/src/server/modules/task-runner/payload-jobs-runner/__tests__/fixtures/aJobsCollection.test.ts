import { describe, expect, it } from "vitest";
import type { Where } from "payload";

import { aJob, WORKFLOW } from "./aJob.js";
import { aJobsCollection } from "./aJobsCollection.js";

const FLAGS = { hasError: false, processing: false, error: null, waitUntil: null };
type Fake = ReturnType<typeof aJobsCollection>;

function byId(id: string): Where {
  return { id: { equals: id } };
}

function find(fake: Fake, where: Where) {
  return fake.jobs.find({ collection: "payload-jobs", depth: 0, pagination: false, where });
}

function update(fake: Fake, where: Where) {
  return fake.jobs.update({ collection: "payload-jobs", depth: 0, where, data: FLAGS });
}

describe("the fake jobs collection", () => {
  it("evaluates and / equals on id, hasError, processing and workflowSlug", async () => {
    const fake = aJobsCollection({
      jobs: [
        aJob({ id: "a" }),
        aJob({ id: "b", hasError: false }),
        aJob({ id: "c", processing: true }),
        aJob({ id: "d", workflowSlug: "other" }),
      ],
    });
    const where: Where = {
      and: [
        { workflowSlug: { equals: WORKFLOW } },
        { hasError: { equals: true } },
        { processing: { equals: false } },
      ],
    };
    expect((await find(fake, where)).docs).toEqual([fake.rows.get("a")]);
    expect((await find(fake, byId("b"))).docs).toEqual([fake.rows.get("b")]);
  });

  it("throws on a where form it does not evaluate", async () => {
    const fake = aJobsCollection({ jobs: [aJob()] });
    await expect(find(fake, { id: { not_in: ["job-1"] } })).rejects.toThrow("does not evaluate");
    await expect(find(fake, { createdAt: { equals: "x" } })).rejects.toThrow("does not evaluate");
    await expect(find(fake, { or: [byId("job-1")] })).rejects.toThrow("does not evaluate");
  });

  it("applies the cancel hook once to a job stored as cancelled", async () => {
    const fake = aJobsCollection({ jobs: [aJob({ error: { cancelled: true } })] });
    const first = await update(fake, byId("job-1"));
    expect(first.docs[0]).toMatchObject({ hasError: true, processing: false, error: null });
    const second = await update(fake, byId("job-1"));
    expect(second.docs[0]).toMatchObject({ hasError: false });
  });

  it("applies the cancel hook again when the stored row is cancelled again", async () => {
    const fake = aJobsCollection({
      jobs: [aJob({ error: { cancelled: true } })],
      afterWrite: (number) => number === 1 && fake.mutate("job-1", { error: { cancelled: true } }),
    });
    const hasError: unknown[] = [];
    for (let i = 0; i < 3; i++) {
      hasError.push((await update(fake, byId("job-1"))).docs[0]?.hasError);
    }
    expect(hasError).toEqual([true, true, false]);
  });

  it("keeps waitUntil and completedAt on a write the hook raises, as the hook does", async () => {
    const fake = aJobsCollection({
      jobs: [aJob({ error: { cancelled: true }, waitUntil: "2027-01-01T00:00:00.000Z" })],
    });
    const result = await fake.jobs.update({
      collection: "payload-jobs",
      depth: 0,
      where: byId("job-1"),
      data: { ...FLAGS, completedAt: "2026-12-15T00:00:00.000Z" },
    });
    expect(result.docs[0]).toMatchObject({
      waitUntil: "2027-01-01T00:00:00.000Z",
      completedAt: null,
    });
  });

  it("leaves a job that was not stored as cancelled alone", async () => {
    const fake = aJobsCollection({ jobs: [aJob()] });
    expect((await update(fake, byId("job-1"))).docs[0]).toMatchObject({ hasError: false });
  });

  it("returns errors instead of docs for a configured write, and changes nothing", async () => {
    const fake = aJobsCollection({ jobs: [aJob()], failWrite: { 1: "errors" } });
    const result = await update(fake, byId("job-1"));
    expect(result.docs).toEqual([]);
    expect(result.errors).toHaveLength(1);
    expect(fake.rows.get("job-1")?.hasError).toBe(true);
  });

  it("throws on a configured write and a configured find", async () => {
    const boom = new Error("boom");
    const fake = aJobsCollection({ jobs: [aJob()], failWrite: { 1: boom }, failFind: boom });
    await expect(update(fake, byId("job-1"))).rejects.toBe(boom);
    await expect(find(fake, byId("job-1"))).rejects.toBe(boom);
  });

  it("runs a callback after the Nth write, with the write already applied", async () => {
    const seen: unknown[] = [];
    const fake = aJobsCollection({
      jobs: [aJob()],
      afterWrite: (number) => seen.push([number, fake.rows.get("job-1")?.hasError]),
    });
    await update(fake, byId("job-1"));
    expect(seen).toEqual([[1, false]]);
  });

  it("runs a callback between a write's find and its write, and the write undoes the change, as Payload's update does", async () => {
    const ran: number[] = [];
    const fake = aJobsCollection({
      jobs: [aJob()],
      betweenReadAndWrite: (number) => {
        ran.push(number);
        fake.mutate("job-1", { updatedAt: "2026-12-15T00:00:00.000Z" });
      },
    });
    await update(fake, byId("job-1"));
    expect(ran).toEqual([1]);
    expect(fake.rows.get("job-1")?.updatedAt).toBe(aJob().updatedAt);
  });

  it("refuses to change a row it does not hold", () => {
    const fake = aJobsCollection({ jobs: [] });
    expect(() => fake.mutate("job-1", { processing: true })).toThrow("has no job job-1");
  });

  it("lets a test delete a row between calls", async () => {
    const fake = aJobsCollection({ jobs: [aJob()] });
    fake.rows.delete("job-1");
    expect((await find(fake, byId("job-1"))).docs).toEqual([]);
    expect((await update(fake, byId("job-1"))).docs).toEqual([]);
  });

  it("records the req of every call, so a test can see whose transaction a call joined", async () => {
    const fake = aJobsCollection({ jobs: [aJob()] });
    await fake.jobs.find({
      collection: "payload-jobs",
      depth: 0,
      pagination: false,
      where: byId("job-1"),
      req: { transactionID: 7 },
    });
    await fake.jobs.update({
      collection: "payload-jobs",
      depth: 0,
      where: byId("job-1"),
      data: FLAGS,
      req: { transactionID: 8 },
    });
    await update(fake, byId("job-1"));
    expect(fake.finds[0]?.req).toEqual({ transactionID: 7 });
    expect(fake.updates.map((call) => call.req)).toEqual([{ transactionID: 8 }, undefined]);
  });

  it("drops a transaction a throw ends, and counts every later call that still names it", async () => {
    const fake = aJobsCollection({
      jobs: [aJob()],
      failWrite: { 1: new Error("boom") },
      aThrowDropsTheTransaction: true,
    });
    const inTransaction = (transactionID: number) => {
      return fake.jobs.update({
        collection: "payload-jobs",
        depth: 0,
        where: byId("job-1"),
        data: FLAGS,
        req: { transactionID },
      });
    };

    await expect(inTransaction(7)).rejects.toThrow("boom");
    await inTransaction(8);
    expect(fake.callsOnADroppedTransaction()).toBe(0);
    await inTransaction(7);
    await fake.jobs.find({
      collection: "payload-jobs",
      depth: 0,
      pagination: false,
      where: byId("job-1"),
      req: { transactionID: 7 },
    });
    expect(fake.callsOnADroppedTransaction()).toBe(2);
  });

  it("records every call with its where and data", async () => {
    const fake = aJobsCollection({ jobs: [aJob()] });
    await find(fake, byId("job-1"));
    await update(fake, byId("job-1"));
    expect(fake.finds).toEqual([{ where: byId("job-1") }]);
    expect(fake.updates).toEqual([{ where: byId("job-1"), data: FLAGS }]);
  });

  describe("for the bulk retry", () => {
    const withHandle = (id: string, handle: string) =>
      aJob({ id, input: { handle, locales: ["de"] } });

    it("evaluates in on id and on input.handle", async () => {
      const fake = aJobsCollection({
        jobs: [withHandle("a", "h-a"), withHandle("b", "h-b"), withHandle("c", "h-c")],
      });
      const byIds = await find(fake, { id: { in: ["a", "c"] } });
      const byHandles = await find(fake, { "input.handle": { in: ["h-b", "h-c"] } });
      expect(byIds.docs.map((doc) => (doc as { id: string }).id)).toEqual(["a", "c"]);
      expect(byHandles.docs.map((doc) => (doc as { id: string }).id)).toEqual(["b", "c"]);
    });

    it("runs a hook between its read and the answer, so a claim or a deletion can land there", async () => {
      const fake = aJobsCollection({
        jobs: [aJob()],
        afterFind: () => fake.rows.delete("job-1"),
      });
      const first = await find(fake, byId("job-1"));
      expect(first.docs).toHaveLength(1);
      expect((await find(fake, byId("job-1"))).docs).toHaveLength(0);
    });

    it("fails the read it is told to fail, and only that one", async () => {
      const fake = aJobsCollection({ jobs: [aJob()], failFindOn: { 2: new Error("second read") } });
      await find(fake, byId("job-1"));
      await expect(find(fake, byId("job-1"))).rejects.toThrow("second read");
      await expect(find(fake, byId("job-1"))).resolves.toBeDefined();
    });

    it("records the most writes in flight at once", async () => {
      const fake = aJobsCollection({
        jobs: [aJob({ id: "a" }), aJob({ id: "b" }), aJob({ id: "c" })],
      });
      await Promise.all(["a", "b", "c"].map((id) => update(fake, byId(id))));
      expect(fake.mostWritesInFlight()).toBe(3);
      await update(fake, byId("a"));
      expect(fake.mostWritesInFlight()).toBe(3);
    });
  });
});
