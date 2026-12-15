import { readJob, reopenJob } from "../reopenJob";
import { cancelDoc, openJobCount, QUEUE, queuedRun, runJob, takenBy, type World } from "../world";

export async function cancelledJobNeedsTwoWrites(world: World) {
  const run = await queuedRun(world, ["fr"]);
  const others = (await openJobCount(world)) - 1;
  if (others !== 0)
    throw new Error(`${others} other jobs are open, so a pass of the picker would take them`);
  await world.payload.jobs.cancel({ where: { id: { equals: run.jobId } }, queue: QUEUE });
  const cancelled = await readJob(world.payload, run.jobId);
  if (!cancelled) throw new Error("the cancelled job is gone");

  let tookBetween = 0;
  const result = await reopenJob(world.payload, cancelled, {
    onlyIfStopped: true,
    seams: {
      betweenWrites: async () => {
        const byPicker = await world.payload.jobs.run({ queue: QUEUE, limit: 50 });
        const byRetry = await runJob(world, run.jobId);
        tookBetween += takenBy(byPicker) + takenBy(byRetry);
      },
    },
  });
  const after = await readJob(world.payload, run.jobId);
  await cancelDoc(world, run.docId);

  return {
    stoppedBy: { cancelled: cancelled.error?.cancelled === true, hasError: cancelled.hasError },
    firstWriteLeftHasError:
      result.writes[0]?.matched === true && result.writes[0].hasErrorAfter === true,
    secondWriteMatched: result.writes[1]?.matched === true,
    writes: result.writes.length,
    answer: result.answer,
    pickerTookBetween: tookBetween,
    finalOpen: after?.hasError === false && after.processing === false && !after.error,
  };
}
