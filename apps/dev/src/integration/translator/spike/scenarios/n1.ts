import { reopenJobs } from "../reopenJobs";
import { byHandle, drain, enqueue, failedRun, mark, rowsOfDoc, type World } from "../world";

export async function aChunkCutBeforeItsRequeue(world: World) {
  const older = await failedRun(world, ["fr"], ["fr"]);
  const [opened] = await reopenJobs(world.payload, [older.handle], {
    onlyIfStopped: true,
    concurrency: 1,
  });

  const [newer] = await enqueue(world, [older.docId], ["fr"], true);
  const rowsBefore = await rowsOfDoc(world, older.docId);

  const before = mark(world);
  await drain(world, byHandle([older.handle, ...(newer ? [newer.handle] : [])]));
  const calls = world.provider.calls.slice(before).filter((call) => call.lng === "fr");

  const rows = await rowsOfDoc(world, older.docId);
  const published = await world.payload.findByID({
    collection: "docs",
    id: older.docId,
    locale: "fr",
    draft: false,
    fallbackLocale: false,
  });
  const title = (published as unknown as { title?: string }).title ?? "";

  return {
    reopenAnswer: opened?.answer,
    admitted: newer !== undefined,
    rowsBeforeTheDrain: rowsBefore.map(
      (row) => `${row.handle === older.handle ? "older" : "newer"}:${row.outcome}`
    ),
    providerCallsForTheLocale: calls.length,
    overlapping: calls.length === 2 && (calls[1]?.at ?? 0) < (calls[0]?.doneAt ?? 0),
    olderRunPublishSetting: rows.find((row) => row.handle === older.handle)?.publishOnTranslation,
    newerRunPublishSetting: rows.find((row) => row.handle === newer?.handle)?.publishOnTranslation,
    winnerPublishSetting: title.startsWith("fr:"),
    endRows: rows.map((row) => `${row.handle === older.handle ? "older" : "newer"}:${row.outcome}`),
  };
}
