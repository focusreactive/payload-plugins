import { putBackChunk } from "../putBackChunk";
import { reopenJobs } from "../reopenJobs";
import { findByDocuments, healVerdict } from "../retryable";
import { JOBS } from "../probe";
import { byHandle, drain, failedRun, type World } from "../world";

export async function whatReopenAnswers(world: World) {
  const delivered = await failedRun(world, ["fr"], ["fr"]);
  const { outcomes } = await putBackChunk(world, [delivered.docId], {
    afterReopen: async () => {
      await drain(world, byHandle([delivered.handle]));
    },
  });
  const [outcome] = outcomes;
  const rows = await findByDocuments(world, [delivered.docId]);
  const verdict = healVerdict(delivered.handle, rows);

  const gone = await failedRun(world, ["fr"], ["fr"]);
  await world.payload.delete({ collection: JOBS, where: { id: { equals: gone.jobId } } });
  const [missing] = await reopenJobs(world.payload, [gone.handle], {
    onlyIfStopped: true,
    concurrency: 1,
  });

  return {
    completedAnswer: outcome?.healAnswer,
    firstRequeueMatched: outcome?.requeueMatched,
    healFinal: outcome?.final,
    healSeesNoFailedRow: verdict.kind === "go" && verdict.expected.length === 0,
    missingAnswer: missing?.answer,
  };
}
