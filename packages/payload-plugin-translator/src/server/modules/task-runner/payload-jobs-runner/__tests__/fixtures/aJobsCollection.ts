import type { Where } from "payload";

import type { RequestScope } from "../../../../../shared/payload/RequestScope.shapes.js";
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
  afterFind?: (findNumber: number) => void;
  failWrite?: Record<number, Error | "errors">;
  failFind?: Error;
  failFindOn?: Record<number, Error>;
  aThrowDropsTheTransaction?: boolean;
}) {
  const rows = new Map<FakeJob["id"], FakeJob>(
    options.jobs.map((job) => [job.id, structuredClone(job)])
  );
  const updates: { where: Where; data: Record<string, unknown>; req?: RequestScope }[] = [];
  const finds: { where: Where; req?: RequestScope }[] = [];
  const flight = { now: 0, most: 0 };
  const dropped = new Set<RequestScope["transactionID"]>();
  let onADroppedTransaction = 0;

  const ride = (req: RequestScope | undefined): void => {
    if (req?.transactionID !== undefined && dropped.has(req.transactionID)) {
      onADroppedTransaction += 1;
    }
  };

  const dropOnThrow = (req: RequestScope | undefined, failure: Error): Error => {
    if (options.aThrowDropsTheTransaction && req?.transactionID !== undefined) {
      dropped.add(req.transactionID);
    }
    return failure;
  };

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
    async update({ where, data, req }) {
      updates.push({ where, data, req });
      const number = updates.length;
      flight.now += 1;
      flight.most = Math.max(flight.most, flight.now);
      await Promise.resolve();
      ride(req);
      try {
        const failure = options.failWrite?.[number];
        if (failure instanceof Error) throw dropOnThrow(req, failure);
        const read = matching(where);
        options.betweenReadAndWrite?.(number);
        if (failure === "errors") return { docs: [], errors: [{ message: "write failed" }] };
        const docs = read.map((row) => writeBackThroughCancelHook(row, data));
        options.afterWrite?.(number);
        return { docs, errors: [] };
      } finally {
        flight.now -= 1;
      }
    },
    async find({ where, req }) {
      finds.push({ where, req });
      const number = finds.length;
      ride(req);
      const failure = options.failFind ?? options.failFindOn?.[number];
      if (failure) throw dropOnThrow(req, failure);
      const docs = matching(where);
      options.afterFind?.(number);
      return { docs };
    },
  };

  return {
    jobs,
    rows,
    updates,
    finds,
    mutate,
    mostWritesInFlight: () => flight.most,
    callsOnADroppedTransaction: () => onADroppedTransaction,
  };
}
