import { holdsJobWrite } from "../probe";
import { putBackChunk } from "../putBackChunk";
import { readJob } from "../reopenJob";
import { recheck } from "../retryable";
import {
  failedRun,
  failWhileDraining,
  rowsOfHandle,
  runJob,
  type StagedRun,
  type World,
} from "../world";

async function endState(world: World, run: StagedRun) {
  const rows = await rowsOfHandle(world, run.handle);
  const job = await readJob(world.payload, run.jobId);
  return {
    rowsLive: rows.filter((row) => row.settledAt === null).length,
    jobOpen: job?.hasError === false && job.processing === false && !job.completedAt,
    jobStopped: job?.hasError === true && job.processing === false,
    liveLocales: rows
      .filter((row) => row.settledAt === null)
      .map((row) => row.targetLng)
      .sort(),
  };
}

export async function t2(world: World) {
  const run = await failedRun(world, ["de", "fr", "es"], ["fr"]);
  const { outcomes } = await putBackChunk(world, [run.docId], {
    afterReopen: () => failWhileDraining(world, [run.handle], ["fr"]),
  });
  const [outcome] = outcomes;
  const end = await endState(world, run);
  return {
    firstRequeueMatched: outcome?.requeueMatched,
    partialMatch: outcome?.requeueMatched === 1,
    healAnswer: outcome?.healAnswer,
    healMatched: outcome?.healMatched,
    final: outcome?.final,
    endRowsLive: end.rowsLive,
    endLiveLocales: end.liveLocales,
    endJobOpen: end.jobOpen,
  };
}

export async function r2(world: World) {
  const run = await failedRun(world, ["fr"], ["fr"]);
  const stale = await recheck(world, [run.docId]);
  await putBackChunk(world, [run.docId]);
  await failWhileDraining(world, [run.handle], ["fr"]);
  const { outcomes } = await putBackChunk(world, [run.docId], { verdicts: stale });
  const [outcome] = outcomes;
  const end = await endState(world, run);
  return {
    reopenAnswer: outcome?.reopen,
    requeueMatched: outcome?.requeueMatched,
    healAnswer: outcome?.healAnswer,
    final: outcome?.final,
    endRowsLive: end.rowsLive,
    endJobOpen: end.jobOpen,
  };
}

export async function t2b(world: World) {
  const run = await failedRun(world, ["fr", "es"], ["fr"]);
  const held = world.probe.hold(
    holdsJobWrite(
      String(run.jobId),
      "updateJobs",
      (data) => data?.hasError === true && data.processing === false
    )
  );
  let running: Promise<unknown> = Promise.resolve();
  let readWhileHeld: Awaited<ReturnType<typeof readJob>>;

  const { outcomes } = await putBackChunk(world, [run.docId], {
    afterReopen: async () => {
      world.provider.failing = new Set(["fr"]);
      running = runJob(world, run.jobId);
      await held.entered;
      readWhileHeld = await readJob(world.payload, run.jobId);
    },
  });
  held.release();
  await running;
  world.provider.failing = new Set();

  const [outcome] = outcomes;
  const end = await endState(world, run);
  return {
    heldReproduced: readWhileHeld?.processing === true && readWhileHeld.hasError === false,
    healAnswer: outcome?.healAnswer,
    final: outcome?.final,
    endJobStopped: end.jobStopped,
    endRowLive: end.rowsLive > 0,
    endLiveLocales: end.liveLocales,
  };
}
