import type { Where } from "payload";

import type { JobsStore } from "../../store/JobsStore.shapes.js";
import { type FakeJob } from "./aJob.js";
import { matchesWhere } from "./matchesWhere.js";

function wasCancelled(job: FakeJob): boolean {
  const { error } = job;
  return typeof error === "object" && error !== null && "cancelled" in error && !!error.cancelled;
}

export function aJobsCollection(options: {
  jobs: FakeJob[];
  betweenReadAndWrite?: (writeNumber: number) => void;
  afterWrite?: (writeNumber: number) => void;
  failWrite?: Record<number, Error | "errors">;
  failFind?: Error;
}) {
  const rows = new Map<FakeJob["id"], FakeJob>(
    options.jobs.map((job) => [job.id, structuredClone(job)])
  );
  const updates: { where: Where; data: Record<string, unknown> }[] = [];
  const finds: { where: Where }[] = [];

  const matching = (where: Where): FakeJob[] => {
    return [...rows.values()]
      .filter((row) => matchesWhere(row, where))
      .map((row) => structuredClone(row));
  };

  const writeBackThroughCancelHook = (read: FakeJob, data: Record<string, unknown>): FakeJob => {
    const { waitUntil: _waitUntil, completedAt: _completedAt, ...kept } = data;
    const written = wasCancelled(read)
      ? { ...read, ...kept, hasError: true, processing: false }
      : { ...read, ...data };
    rows.set(read.id, written);
    return structuredClone(written);
  };

  const mutate = (id: FakeJob["id"], change: Partial<FakeJob>): void => {
    const row = rows.get(id);
    if (!row) throw new Error(`the fake jobs collection has no job ${id}`);
    Object.assign(row, change);
  };

  const jobs: JobsStore = {
    async update({ where, data }) {
      updates.push({ where, data });
      const number = updates.length;
      const failure = options.failWrite?.[number];
      if (failure instanceof Error) throw failure;
      const read = matching(where);
      options.betweenReadAndWrite?.(number);
      if (failure === "errors") return { docs: [], errors: [{ message: "write failed" }] };
      const docs = read.map((row) => writeBackThroughCancelHook(row, data));
      options.afterWrite?.(number);
      return { docs, errors: [] };
    },
    async find({ where }) {
      finds.push({ where });
      if (options.failFind) throw options.failFind;
      return { docs: matching(where) };
    },
  };

  return { jobs, rows, updates, finds, mutate };
}
