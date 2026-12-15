import { readJob, reopenJob, type ReopenOptions } from "../reopenJob";
import { failedRun, runJob, waitUntil, type StagedRun, type World } from "../world";

const CLAIM_HELD_MS = 400;

type Claimed = { held: Promise<unknown> };

async function claimInTheMiddle(world: World, run: StagedRun): Promise<Claimed> {
  const job = await readJob(world.payload, run.jobId);
  if (!job) throw new Error("the job to claim is gone");
  await reopenJob(world.payload, job, { onlyIfStopped: false });
  world.provider.delayMs = CLAIM_HELD_MS;
  const held = runJob(world, run.jobId);
  const processing = await waitUntil(async () => {
    return (await readJob(world.payload, run.jobId))?.processing === true;
  });
  if (!processing) throw new Error("the claim never landed");
  return { held };
}

async function reopenAfterAClaim(world: World, options: ReopenOptions) {
  const run = await failedRun(world, ["fr"], ["fr"]);
  const job = await readJob(world.payload, run.jobId);
  if (!job) throw new Error("the stopped job is gone");
  let claim: Claimed | undefined;
  world.provider.failing = new Set();

  const result = await reopenJob(world.payload, job, {
    ...options,
    seams: {
      beforeWrite: async () => {
        claim = await claimInTheMiddle(world, run);
      },
    },
  });
  const after = await readJob(world.payload, run.jobId);
  await claim?.held;
  world.provider.delayMs = 0;
  return { answer: result.answer, keepsTheClaim: after?.processing === true };
}

export async function claimBeforeTheWrite(world: World) {
  const guarded = await reopenAfterAClaim(world, { onlyIfStopped: true });
  const unguarded = await reopenAfterAClaim(world, { onlyIfStopped: false });
  return {
    guardedAnswer: guarded.answer,
    guardedKeepsTheClaim: guarded.keepsTheClaim,
    unguardedAnswer: unguarded.answer,
    unguardedKeepsTheClaim: unguarded.keepsTheClaim,
  };
}
