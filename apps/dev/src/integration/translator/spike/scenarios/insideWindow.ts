import { holdsJobWrite } from "../probe";
import { readJob, reopenJob, type ReopenAnswer, type WriteStrategy } from "../reopenJob";
import {
  failedRun,
  runJob,
  sleep,
  takenBy,
  waitMicro,
  waitUntil,
  type StagedRun,
  type World,
} from "../world";

const CLAIM_HELD_MS = 400;
const STRESS_ITERATIONS = 300;
const STRESS_JOBS = 10;
const STRESS_RUN_MS = 15;
const PICKER_TAIL_MS = 60;

async function heldWindow(world: World, strategy: WriteStrategy) {
  const run = await failedRun(world, ["fr"], ["fr"]);
  const job = await readJob(world.payload, run.jobId);
  if (!job) throw new Error("the stopped job is gone");

  const held = world.probe.hold(holdsJobWrite(String(run.jobId), "updateOne"));
  const first = reopenJob(world.payload, job, { onlyIfStopped: true, strategy });
  await held.entered;
  const readWhileHeld = await readJob(world.payload, run.jobId);

  const second = await reopenJob(world.payload, job, { onlyIfStopped: true, strategy });
  world.provider.delayMs = CLAIM_HELD_MS;
  const running = runJob(world, run.jobId);
  const claimed = await waitUntil(async () => {
    return (await readJob(world.payload, run.jobId))?.processing === true;
  });

  held.release();
  const firstAnswer = await first;
  const afterRelease = await readJob(world.payload, run.jobId);
  const secondPick = await runJob(world, run.jobId);
  await running;
  world.provider.delayMs = 0;

  return {
    strategy,
    reproduced: readWhileHeld?.hasError === true && claimed,
    claimReverted: claimed && afterRelease?.processing === false,
    secondClaimTaken: takenBy(secondPick),
    answers: { held: firstAnswer.answer, other: second.answer },
  };
}

async function picker(world: World, run: StagedRun, until: { done: boolean }): Promise<void> {
  while (!until.done) {
    await runJob(world, run.jobId);
    await waitMicro(Math.random() * 3);
  }
}

function overlapping(calls: { at: number; doneAt: number }[]): number {
  let overlaps = 0;
  for (const [index, call] of calls.entries()) {
    for (const other of calls.slice(index + 1)) {
      if (other.at < call.doneAt && call.at < other.doneAt) overlaps += 1;
    }
  }
  return overlaps;
}

type Shape = { reopeners: number; pickers: number };

async function stressOnce(world: World, run: StagedRun, strategy: WriteStrategy, shape: Shape) {
  const job = await readJob(world.payload, run.jobId);
  if (!job) throw new Error("the stopped job is gone");
  const from = world.provider.calls.length;
  const until = { done: false };
  const pickers = Array.from({ length: shape.pickers }, () => picker(world, run, until));
  const reopeners = Array.from({ length: shape.reopeners }, () => {
    return reopenJob(world.payload, job, { onlyIfStopped: true, strategy });
  });
  const answers: ReopenAnswer[] = (await Promise.all(reopeners)).map((one) => one.answer);
  await sleep(PICKER_TAIL_MS);
  until.done = true;
  await Promise.all(pickers);
  await waitUntil(async () => (await readJob(world.payload, run.jobId))?.processing !== true);
  const calls = world.provider.calls.slice(from);
  return { answers, executions: calls.length, overlaps: overlapping(calls) };
}

async function stopAgain(world: World, run: StagedRun): Promise<void> {
  const job = await readJob(world.payload, run.jobId);
  if (job && !job.hasError && !job.completedAt) {
    await runJob(world, run.jobId);
  }
}

async function stress(world: World, strategy: WriteStrategy, shape: Shape) {
  const pool: StagedRun[] = [];
  for (let index = 0; index < STRESS_JOBS; index++) {
    pool.push(await failedRun(world, ["fr"], ["fr"]));
  }
  world.provider.failing = new Set(["fr"]);
  world.provider.delayMs = STRESS_RUN_MS;
  let doubleExecutions = 0;
  let extraSequentialRuns = 0;
  let everyReopenerAnsweredReopened = 0;
  for (let index = 0; index < STRESS_ITERATIONS; index++) {
    const run = pool[index % STRESS_JOBS];
    if (!run) continue;
    const seen = await stressOnce(world, run, strategy, shape);
    if (seen.overlaps > 0) doubleExecutions += 1;
    else if (seen.executions > 1) extraSequentialRuns += 1;
    if (seen.answers.every((answer) => answer === "reopened")) everyReopenerAnsweredReopened += 1;
    await stopAgain(world, run);
  }
  world.provider.failing = new Set();
  world.provider.delayMs = 0;
  return {
    strategy,
    ...shape,
    iterations: STRESS_ITERATIONS,
    doubleExecutions,
    extraSequentialRuns,
    everyReopenerAnsweredReopened,
  };
}

export async function insideTheWindow(world: World) {
  return {
    held: await heldWindow(world, "local-api"),
    heldMinimalData: await heldWindow(world, "local-api-minimal"),
    stress: await stress(world, "local-api", { reopeners: 2, pickers: 1 }),
    stressColumns: await stress(world, "db-columns", { reopeners: 2, pickers: 1 }),
    controlOneReopenerTwoPickers: await stress(world, "local-api", { reopeners: 1, pickers: 2 }),
  };
}
