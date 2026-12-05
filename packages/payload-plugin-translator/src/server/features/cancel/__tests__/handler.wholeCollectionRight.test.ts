import { describe, it, expect, vi, beforeEach } from "vitest";
import type { CollectionSlug, Payload, PayloadRequest } from "payload";

import type { TaskRunner } from "../../../modules/task-runner/index.js";
import { DEFAULT_MAX_DOCUMENTS_PER_REQUEST } from "../../../../settings.js";
import {
  runRow,
  storeDouble,
  type RunRecordStoreDouble,
} from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";

vi.mock("../../../shared/access/refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

const { CancelHandler } = await import("../handler.js");

const ANNA = { id: "anna", collection: "users" };
const EVERY_RIGHT = {
  translate: () => true,
  translateInBulk: () => true,
  publish: () => true,
  manageJobs: () => true,
};

const liveRun = runRow({
  handle: "mine",
  collectionSlug: "posts" as CollectionSlug,
  collectionId: "d1",
  requesterId: "anna",
  requesterCollection: "users",
});

describe("cancelling a whole collection asks for the right to act in bulk", () => {
  let runner: TaskRunner;
  let runs: RunRecordStoreDouble;

  const request = (body: Record<string, unknown>): PayloadRequest =>
    ({
      payload: {} as Payload,
      user: ANNA,
      json: vi.fn().mockResolvedValue({ collection_slug: "posts", ...body }),
    }) as unknown as PayloadRequest;

  const handlerWhoseBulkRightIs = (translateInBulk: boolean) => {
    return new CancelHandler(
      {
        availableCollections: new Set<CollectionSlug>(["posts" as CollectionSlug]),
        maxDocumentsPerRequest: DEFAULT_MAX_DOCUMENTS_PER_REQUEST,
        access: { ...EVERY_RIGHT, translateInBulk: () => translateInBulk },
      },
      {
        create: vi.fn().mockReturnValue(runner),
        capabilities: { stop: true, run: true },
        report: vi.fn(),
      },
      () => runs
    );
  };

  beforeEach(() => {
    vi.clearAllMocks();
    runner = {
      enqueue: vi.fn(),
      stop: vi.fn().mockResolvedValue(undefined),
      run: vi.fn(),
    } as unknown as TaskRunner;
    runs = storeDouble({
      findLiveForDocuments: vi.fn().mockResolvedValue([liveRun]),
      findLiveInCollection: vi.fn().mockResolvedValue([liveRun]),
    });
  });

  it("refuses a sweep of the whole collection when the right is withheld", async () => {
    const response = await handlerWhoseBulkRightIs(false).handle(request({ select_all: true }));

    expect(response.status).toBe(403);
  });

  it("reads nothing and stops nothing when it refuses", async () => {
    await handlerWhoseBulkRightIs(false).handle(request({ select_all: true }));

    expect(runs.findLiveInCollection).not.toHaveBeenCalled();
    expect(runner.stop).not.toHaveBeenCalled();
  });

  it("sweeps the collection when the right is granted", async () => {
    const response = await handlerWhoseBulkRightIs(true).handle(request({ select_all: true }));

    expect(response.status).toBe(204);
    expect(runner.stop).toHaveBeenCalledWith(["mine"]);
  });

  it("does not ask for it when the request names its documents", async () => {
    const response = await handlerWhoseBulkRightIs(false).handle(
      request({ collection_id: ["d1"] })
    );

    expect(response.status).toBe(204);
    expect(runner.stop).toHaveBeenCalledWith(["mine"]);
  });
});
