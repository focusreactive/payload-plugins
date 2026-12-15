import { click, type Click } from "../click";
import { failWhileDraining, round, summarise, type World } from "../world";
import type { Population } from "./population";

const CLICKS = 3;
const CAP = 500;

const PHASES = ["plan", "recheck", "reopen", "requeue", "verify"] as const;

function describeClick(one: Click) {
  const finals: Record<string, number> = {};
  for (const outcome of one.outcomes) finals[outcome.final] = (finals[outcome.final] ?? 0) + 1;
  return {
    runs: one.runs,
    totalMs: round(one.totalMs),
    phases: Object.fromEntries(PHASES.map((phase) => [phase, round(one.phases[phase])])),
    finals,
    heals: one.outcomes.filter((outcome) => outcome.healAnswer !== null).length,
  };
}

export async function clicks(world: World, population: Population) {
  const done: Click[] = [];
  for (let index = 0; index < CLICKS; index++) {
    await failWhileDraining(
      world,
      population.runs.map((run) => run.handle),
      ["fr"]
    );
    done.push(await click(world, CAP));
  }
  const phases = Object.fromEntries(
    PHASES.map((phase) => [phase, round(summarise(done.map((one) => one.phases[phase])).p50Ms)])
  );
  return {
    runs: Math.min(...done.map((one) => one.runs)),
    rowsPerRun: 2,
    clicks: done.map(describeClick),
    ...summarise(done.map((one) => one.totalMs)),
    phases,
    handleWindow: summarise(done.flatMap((one) => one.windows)),
  };
}
