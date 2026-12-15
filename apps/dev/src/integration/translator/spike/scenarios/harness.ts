import { holdsJobWrite, JOBS } from "../probe";
import { readJob, reopenJob } from "../reopenJob";
import {
  cancelDoc,
  drain,
  enqueue,
  failedRun,
  jobOfHandle,
  QUEUE,
  queuedRun,
  rowsOfDoc,
  rowsOfHandle,
  type World,
} from "../world";

export type Precondition = { preconditionHeld: boolean } & Record<string, unknown>;

async function twoRunsOneDocument(world: World): Promise<Precondition> {
  const failed = await failedRun(world, ["fr"], ["fr"]);
  const [second] = await enqueue(world, [failed.docId], ["de"]);
  const rows = await rowsOfDoc(world, failed.docId);
  const handles = new Set(rows.map((row) => row.handle));
  const live = rows.filter((row) => row.settledAt === null);
  await cancelDoc(world, failed.docId);
  return {
    preconditionHeld:
      handles.size === 2 &&
      second !== undefined &&
      live.length === 1 &&
      live[0]?.handle === second.handle &&
      rows.some((row) => row.handle === failed.handle && row.outcome === "failed"),
    handles: handles.size,
  };
}

async function settledAtOrder(world: World): Promise<Precondition> {
  const run = await failedRun(world, ["de", "fr", "es"], ["fr"]);
  const at = Object.fromEntries(
    (await rowsOfHandle(world, run.handle)).map((row) => [row.targetLng, row.settledAt ?? ""])
  );
  const distinct = new Set(Object.values(at)).size === 3;
  return {
    preconditionHeld: distinct && (at.de ?? "") < (at.fr ?? "") && (at.fr ?? "") < (at.es ?? ""),
    settledAt: at,
  };
}

async function cancelledJob(world: World): Promise<Precondition> {
  const run = await queuedRun(world, ["fr"]);
  await world.payload.jobs.cancel({ where: { id: { equals: run.jobId } }, queue: QUEUE });
  const job = await readJob(world.payload, run.jobId);
  await cancelDoc(world, run.docId);
  return { preconditionHeld: job?.error?.cancelled === true && job.hasError === true };
}

async function heldWrite(world: World): Promise<Precondition> {
  const run = await failedRun(world, ["fr"], ["fr"]);
  const job = await readJob(world.payload, run.jobId);
  if (!job) return { preconditionHeld: false };
  const held = world.probe.hold(holdsJobWrite(String(run.jobId), "updateOne"));
  const writing = reopenJob(world.payload, job, { onlyIfStopped: true });
  await held.entered;
  const whileHeld = await readJob(world.payload, run.jobId);
  held.release();
  await writing;
  const after = await readJob(world.payload, run.jobId);
  await drain(world, { id: { equals: run.jobId } });
  return {
    preconditionHeld:
      whileHeld?.hasError === true && after?.hasError === false && after.processing === false,
  };
}

async function fastFailure(world: World): Promise<Precondition> {
  const started = performance.now();
  const before = world.provider.calls.length;
  const run = await failedRun(world, ["fr"], ["fr"]);
  const [row] = await rowsOfHandle(world, run.handle);
  const calls = world.provider.calls.length - before;
  return {
    preconditionHeld: row?.outcome === "failed" && calls === 1,
    ms: Math.round(performance.now() - started),
  };
}

async function completedJob(world: World): Promise<Precondition> {
  const run = await queuedRun(world, ["de"]);
  await drain(world, { id: { equals: run.jobId } });
  const job = await readJob(world.payload, run.jobId);
  return { preconditionHeld: Boolean(job?.completedAt) };
}

async function missingJob(world: World): Promise<Precondition> {
  const run = await failedRun(world, ["fr"], ["fr"]);
  await world.payload.delete({ collection: JOBS, where: { id: { equals: run.jobId } } });
  const rows = await rowsOfHandle(world, run.handle);
  return {
    preconditionHeld: (await jobOfHandle(world, run.handle)) === undefined && rows.length === 1,
  };
}

export async function buildHarness(world: World): Promise<Record<string, Precondition>> {
  return {
    two_runs_one_document: await twoRunsOneDocument(world),
    settled_at_order: await settledAtOrder(world),
    cancelled_job: await cancelledJob(world),
    held_write: await heldWrite(world),
    fast_failure: await fastFailure(world),
    completed_job: await completedJob(world),
    missing_job: await missingJob(world),
  };
}
