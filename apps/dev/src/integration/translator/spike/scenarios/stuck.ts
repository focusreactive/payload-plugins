import { callEndpoint } from "../../callEndpoint";
import { recordRequeued } from "../requeue";
import { recheck } from "../retryable";
import { cancelDoc, failedRun, rowsOfHandle, type World } from "../world";

type Status = { docs: { collection_id: string; status: string }[] };

export async function aStoppedJobBesideLiveRows(world: World) {
  const run = await failedRun(world, ["fr"], ["fr"]);
  const owed = (await rowsOfHandle(world, run.handle)).map((row) => row.settledAt ?? "").sort();
  await recordRequeued(world.payload, run.handle, owed.at(-1) ?? "");

  const status = await callEndpoint(
    world.payload,
    "get",
    "/translator/collection/:collection_slug",
    {
      routeParams: { collection_slug: "docs" },
    }
  );
  const shown = (status.data as { data: Status }).data.docs.find(
    (doc) => doc.collection_id === run.docId
  );

  const again = await callEndpoint(world.payload, "post", "/translator/enqueue", {
    body: {
      target_lng: ["de"],
      collection_slug: "docs",
      collection_id: [run.docId],
      publish_on_translation: false,
    },
  });
  const answered = (again.data as { data: { busy?: string[]; queued: number } }).data;

  const [verdict] = await recheck(world, [run.docId]);

  const cancel = await cancelDoc(world, run.docId);
  const rows = await rowsOfHandle(world, run.handle);
  const afterwards = await callEndpoint(world.payload, "post", "/translator/enqueue", {
    body: {
      target_lng: ["de"],
      collection_slug: "docs",
      collection_id: [run.docId],
      publish_on_translation: false,
    },
  });
  const admitted = (afterwards.data as { data: { busy?: string[]; queued: number } }).data;
  await cancelDoc(world, run.docId);

  return {
    panelStatus: shown?.status,
    panelReadsQueued: shown?.status === "pending",
    admissionBusy: answered.busy?.includes(run.docId) === true && answered.queued === 0,
    retryPlanSkips: verdict?.kind === "live",
    cancelStatus: cancel.status,
    rowsAfterCancel: rows.map((row) => row.outcome),
    cancelReleases:
      rows.every((row) => row.outcome === "cancelled") &&
      admitted.queued === 1 &&
      admitted.busy === undefined,
  };
}
