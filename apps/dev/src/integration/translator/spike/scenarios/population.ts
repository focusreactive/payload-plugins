import { JOBS, RUNS } from "../probe";
import {
  byHandle,
  enqueue,
  failWhileDraining,
  jobsOf,
  makeDocs,
  summarise,
  type Run,
  type World,
} from "../world";

export type Gap = {
  samples: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
  otherJobWrites: number;
  runsWithOtherJobWrites: number;
  jobWriteShapes: string[];
  failedRunsSeen: number;
};

export type Population = { docIds: string[]; runs: Run[]; gap: Gap };

const GAP_SAMPLES = 200;

async function naturalGap(world: World, runs: Run[], from: number): Promise<Gap> {
  const jobs = await jobsOf(world, byHandle(runs.map((run) => run.handle)));
  const events = world.probe.events.slice(from);
  const gaps: number[] = [];
  const shapes = new Set<string>();
  let otherJobWrites = 0;
  let runsWithOther = 0;

  for (const job of jobs) {
    const id = String(job.id);
    const handle = job.input?.handle;
    const stop = events.find((event) => {
      return (
        event.collection === JOBS &&
        event.call === "updateJobs" &&
        event.jobId === id &&
        event.keys.includes("hasError")
      );
    });
    const lastRunWrite = events
      .filter(
        (event) =>
          event.collection === RUNS && event.handle === handle && stop && event.end <= stop.start
      )
      .at(-1);
    if (!stop || !lastRunWrite) continue;
    gaps.push(stop.start - lastRunWrite.end);
    const others = events.filter((event) => {
      return (
        event.collection === JOBS &&
        event.jobId === id &&
        event !== stop &&
        event.start >= lastRunWrite.end &&
        event.start < stop.start
      );
    });
    otherJobWrites += others.length;
    if (others.length > 0) runsWithOther += 1;
    for (const other of others) shapes.add(`${other.call}: ${other.keys.join(",")}`);
  }
  const sampled = gaps.slice(0, GAP_SAMPLES);
  return {
    samples: sampled.length,
    ...summarise(sampled),
    otherJobWrites,
    runsWithOtherJobWrites: runsWithOther,
    jobWriteShapes: [...shapes],
    failedRunsSeen: gaps.length,
  };
}

export async function buildPopulation(world: World, size: number): Promise<Population> {
  const docIds = await makeDocs(world, size);
  const runs = await enqueue(world, docIds, ["fr", "es"]);
  const from = world.probe.events.length;
  await failWhileDraining(
    world,
    runs.map((run) => run.handle),
    ["fr"]
  );
  return { docIds, runs, gap: await naturalGap(world, runs, from) };
}
