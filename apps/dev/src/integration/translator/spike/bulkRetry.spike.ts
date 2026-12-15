import { aStoppedJobBesideLiveRows } from "./scenarios/stuck";
import { aChunkCutBeforeItsRequeue } from "./scenarios/n1";
import { buildHarness } from "./scenarios/harness";
import { buildPopulation } from "./scenarios/population";
import { cancelledJobNeedsTwoWrites } from "./scenarios/cancelledJob";
import { claimBeforeTheWrite } from "./scenarios/claim";
import { clicks } from "./scenarios/clicks";
import { insideTheWindow } from "./scenarios/insideWindow";
import { paced } from "./scenarios/paced";
import { reopenBatch } from "./scenarios/reopenBatch";
import { requeueScenario } from "./scenarios/requeue";
import { r2, t2, t2b } from "./scenarios/traces";
import { whatReopenAnswers } from "./scenarios/finding3";
import { bootWorld } from "./world";

const POPULATION = 500;

const adapter = process.env.DB_ADAPTER ?? "sqlite";
const progress = (what: string): void => {
  console.error(`[spike ${adapter}] ${what}`);
};

async function measured<Result>(what: string, work: () => Promise<Result>): Promise<Result> {
  const started = performance.now();
  const result = await work();
  progress(`${what} done in ${Math.round(performance.now() - started)} ms`);
  return result;
}

async function spike() {
  const world = await bootWorld();
  try {
    const scenarios = await measured("harness", () => buildHarness(world));
    const requeue = await measured("requeue", () => requeueScenario(world));
    const claim = await measured("claim", () => claimBeforeTheWrite(world));
    const insideWindow = await measured("insideWindow", () => insideTheWindow(world));
    const cancelledJob = await measured("cancelledJob", () => cancelledJobNeedsTwoWrites(world));
    const t2Result = await measured("t2", () => t2(world));
    const r2Result = await measured("r2", () => r2(world));
    const t2bGapSource = await measured("population", () => buildPopulation(world, POPULATION));
    const t2bResult = await measured("t2b", () => t2b(world));
    const stuck = await measured("stuck", () => aStoppedJobBesideLiveRows(world));
    const n1 = await measured("n1", () => aChunkCutBeforeItsRequeue(world));
    const finding3 = await measured("finding3", () => whatReopenAnswers(world));
    const pacedResult = await measured("paced", () => paced(world));
    const reopenBatchResult = await measured("reopenBatch", () => reopenBatch(world, t2bGapSource));
    const click = await measured("click", () => clicks(world, t2bGapSource));

    return {
      adapter,
      scenarios,
      reopenBatch: reopenBatchResult,
      paced: pacedResult,
      claim,
      insideWindow,
      cancelledJob,
      requeue,
      t2: t2Result,
      r2: r2Result,
      t2b: { ...t2bResult, gap: t2bGapSource.gap },
      stuck,
      n1,
      finding3,
      click,
    };
  } finally {
    await world.ctx.cleanup();
  }
}

try {
  const result = await spike();
  const failed = Object.entries(result.scenarios).filter(([, one]) => !one.preconditionHeld);
  process.stdout.write(`SPIKE_RESULT ${JSON.stringify(result)}\n`);
  process.exit(failed.length === 0 ? 0 : 1);
} catch (error) {
  console.error(error);
  process.exit(1);
}
