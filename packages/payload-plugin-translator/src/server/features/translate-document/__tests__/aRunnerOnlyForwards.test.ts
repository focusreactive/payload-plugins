import { describe, expect, it, vi } from "vitest";
import type { CollectionSlug, Payload, PayloadRequest } from "payload";

import { filtersFromStore, listsFromStore } from "../../../modules/runs/index.js";
import { assignmentsFromRows } from "../../../modules/runs/runAssignments.js";
import { runRow, storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import type { TaskRunner } from "../../../modules/task-runner/index.js";
import type { RunRef, TaskInput } from "../../../modules/task-runner/types.js";
import {
  authorisedByTheReadFilter,
  authorisedByTheSave,
  type AuthorisedWork,
} from "../../../shared/access/authorised.js";
import { authorisedHandles } from "../../../shared/access/authorisedHandles.js";
import { asRequester } from "../../../shared/payload/RequestScope.shapes.js";
import { recordThenNotify } from "../recordThenNotify.js";

vi.mock("../../../shared/access/refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

const filters: TaskInput["filters"] = [{ kind: "leaves", addresses: ["title"] }];
const lists: TaskInput["lists"] = { rebuild: true, unlinkedLists: "skip", answers: {} };
const anna = asRequester("anna", "users");

const task: TaskInput = {
  collectionSlug: "posts" as CollectionSlug,
  collectionId: "doc-1",
  sourceLng: "en",
  targetLng: "de",
  filters,
  lists,
  publishOnTranslation: true,
};

const payload = { logger: { error: vi.fn() } } as unknown as Payload;

const recordedBy = (report: ReturnType<typeof recordThenNotify>) => {
  const forwarding: Pick<TaskRunner, "enqueue"> = {
    async enqueue(tasks) {
      for (const work of tasks) {
        const run: RunRef = { handle: "run-1", targetLng: work.targetLng };
        await report(payload, run, { state: "queued", work });
      }
      return tasks.map((work) => ({ work, handle: "run-1" }));
    },
  };
  return forwarding;
};

const enqueueRecorded = async (work: AuthorisedWork[]) => {
  const store = storeDouble();
  const report = recordThenNotify({}, () => store);
  await recordedBy(report).enqueue(work);
  return store.recordQueued.mock.calls[0]?.[0];
};

describe("a runner that only forwards the work it was given still yields a whole run record", () => {
  it("records the filters, lists and publish flag of the original ask", async () => {
    const written = await enqueueRecorded(authorisedByTheSave([task], anna));

    expect(filtersFromStore(written.filters)).toEqual(filters);
    expect(listsFromStore(written.lists)).toEqual(lists);
    expect(written.publishOnTranslation).toBe(true);
  });

  it("records the requester who made the request, although the runner dropped the scope", async () => {
    const written = await enqueueRecorded(authorisedByTheSave([task], anna));

    expect(written).toMatchObject({ requesterId: "anna", requesterCollection: "users" });
  });

  it("lets that requester cancel the run without the right to manage jobs", async () => {
    const written = await enqueueRecorded(authorisedByTheSave([task], anna));
    const row = runRow({
      handle: "run-1",
      requesterId: written.requesterId,
      requesterCollection: written.requesterCollection,
    });
    const mayManageJobs = vi.fn().mockResolvedValue(false);

    const answer = await authorisedHandles({
      req: {
        payload,
        user: { id: "anna", collection: "users" },
      } as unknown as PayloadRequest,
      mayManageJobs,
      runs: assignmentsFromRows([row]),
    });

    expect(answer.authorised).toEqual(["run-1"]);
    expect(mayManageJobs).not.toHaveBeenCalled();
  });

  it("records nobody for work the save produced with no actor behind it", async () => {
    const written = await enqueueRecorded(authorisedByTheSave([task], null));

    expect(written).toMatchObject({ requesterId: null, requesterCollection: null });
  });

  it("records the requester for work admitted by the read filter, as it did before", async () => {
    const written = await enqueueRecorded(authorisedByTheReadFilter([task], anna));

    expect(written).toMatchObject({ requesterId: "anna", requesterCollection: "users" });
    expect(listsFromStore(written.lists)).toEqual(lists);
  });

  it("refuses work the plugin never admitted", async () => {
    const forged = { ...task } as unknown as AuthorisedWork;

    await expect(enqueueRecorded([forged])).rejects.toThrow(/without being admitted/u);
  });
});
