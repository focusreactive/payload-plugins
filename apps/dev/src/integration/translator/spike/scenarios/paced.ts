import { putBackChunk } from "../putBackChunk";
import {
  byHandle,
  callsSince,
  drain,
  failedRuns,
  makeDocs,
  mark,
  runRows,
  type World,
} from "../world";

const RUNS_PACED = 25;
const OWED_PER_RUN = 2;

export async function paced(world: World) {
  const docIds = await makeDocs(world, RUNS_PACED);
  const runs = await failedRuns(world, docIds, ["de", "fr", "es"], ["fr"]);
  const handles = runs.map((run) => run.handle);

  const beforePutBack = mark(world);
  const { outcomes } = await putBackChunk(world, docIds);
  const providerCallsBeforeDrain = callsSince(world, beforePutBack);

  const beforeDrain = mark(world);
  await drain(world, byHandle(handles));
  const calls = world.provider.calls.slice(beforeDrain);
  const rows = await runRows(world, { handle: { in: handles } });

  return {
    runs: RUNS_PACED,
    putBack: outcomes.filter((one) => one.final === "put_back").length,
    providerCallsBeforeDrain,
    expectedCalls: RUNS_PACED * OWED_PER_RUN,
    providerCallsAfterDrain: calls.length,
    callsForTheDeliveredLocale: calls.filter((call) => call.lng === "de").length,
    rowsLiveAfterDrain: rows.filter((row) => row.settledAt === null).length,
    rowsDeliveredAfterDrain: rows.filter((row) => row.outcome === "delivered").length,
  };
}
