import { reopenJobs } from "../reopenJobs";
import { byHandle, callsSince, jobsOf, mark, summarise, round, type World } from "../world";
import type { Population } from "./population";

const CONCURRENCY = 10;

export async function reopenBatch(world: World, population: Population) {
  const handles = population.runs.map((run) => run.handle);
  const before = mark(world);
  const started = performance.now();
  const answered = await reopenJobs(world.payload, handles, {
    onlyIfStopped: true,
    concurrency: CONCURRENCY,
  });
  const totalMs = performance.now() - started;

  const answers: Record<string, number> = {};
  for (const one of answered) answers[one.answer] = (answers[one.answer] ?? 0) + 1;
  const times = answered.flatMap((one) => (one.ms === null ? [] : [one.ms]));
  const after = await jobsOf(world, byHandle(handles));

  return {
    calls: times.length,
    concurrency: CONCURRENCY,
    totalMs: round(totalMs),
    ...summarise(times),
    answers,
    providerCallsDuring: callsSince(world, before),
    allOpenAfter:
      after.length === handles.length &&
      after.every((job) => job.hasError === false && job.processing === false && !job.completedAt),
  };
}
