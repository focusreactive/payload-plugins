import { describe, it, expect, vi, beforeEach } from "vitest";
import { type Payload, type PayloadRequest, type CollectionSlug } from "payload";

import type { TaskRunner } from "../../../modules/task-runner/index.js";
import type { RunRecord } from "../../../modules/runs/index.js";
import { runRow, storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";

vi.mock("../../../shared/access/refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

const { RunTranslationHandler } = await import("../handler.js");
const { refusedTargets } = await import("../../../shared/access/refusedTargets.js");

const ANNA = { id: "anna", collection: "users" };
const AVAILABLE = {
  managed: {
    collections: new Set<CollectionSlug>(["posts" as CollectionSlug]),
    globals: new Set<string>(),
  },
  mayManageJobs: async () => true,
};
const MINE: RunRecord = runRow({
  handle: "run-1",
  collectionSlug: "posts" as CollectionSlug,
  collectionId: "d1",
  requesterId: "anna",
  requesterCollection: "users",
});

describe("POST /run asks about the document it was given", () => {
  let runner: TaskRunner;
  let handler: InstanceType<typeof RunTranslationHandler>;

  const request = (): PayloadRequest =>
    ({
      payload: {
        config: { localization: { defaultLocale: "en", locales: ["en", "de"] } },
        collections: {},
        findByID: async () => ({ id: "d1" }),
      } as unknown as Payload,
      user: ANNA,
      routeParams: { collection_slug: "posts", collection_id: "d1" },
    }) as unknown as PayloadRequest;

  const answering = (rows: RunRecord[]) => {
    runner = {
      enqueue: vi.fn(),
      stop: vi.fn(),
      run: vi.fn().mockResolvedValue({ success: true }),
    } as unknown as TaskRunner;
    const runs = storeDouble({ findByDocument: vi.fn().mockResolvedValue(rows) });
    handler = new RunTranslationHandler(
      AVAILABLE,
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
    (refusedTargets as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(new Set<string>());
  });

  const answeringWithOperatorRight = (rows: RunRecord[], manageJobs: boolean) => {
    runner = {
      enqueue: vi.fn(),
      stop: vi.fn(),
      run: vi.fn().mockResolvedValue({ success: true }),
    } as unknown as TaskRunner;
    const runs = storeDouble({ findByDocument: vi.fn().mockResolvedValue(rows) });
    handler = new RunTranslationHandler(
      { ...AVAILABLE, mayManageJobs: async () => manageJobs },
      {
        create: vi.fn().mockReturnValue(runner),
        capabilities: { stop: true, run: true },
        report: vi.fn(),
      },
      () => runs
    );
  };

  it("refuses a run someone else queued when the operator's right is refused", async () => {
    answeringWithOperatorRight([{ ...MINE, requesterId: "bob" }], false);

    const response = await handler.handle(request());

    expect(
      response.status,
      "the gate the handler was configured with has to reach the decision"
    ).toBe(403);
    expect(runner.run).not.toHaveBeenCalled();
  });

  it("runs a run someone else queued when the operator's right is granted", async () => {
    answeringWithOperatorRight([{ ...MINE, requesterId: "bob" }], true);

    await handler.handle(request());

    expect(runner.run).toHaveBeenCalled();
  });

  it("refuses when the caller may not change the run's document", async () => {
    answering([MINE]);
    (refusedTargets as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(new Set(["d1"]));

    const response = await handler.handle(request());

    expect(response.status).toBe(403);
    expect(runner.run).not.toHaveBeenCalled();
  });

  it("refuses a run nobody is recorded as having started", async () => {
    answering([{ ...MINE, requesterId: null, requesterCollection: null }]);

    const response = await handler.handle(request());

    expect(response.status).toBe(403);
    expect(runner.run).not.toHaveBeenCalled();
  });

  it("still answers 404 when the document has no live run", async () => {
    answering([]);

    const response = await handler.handle(request());

    expect(response.status).toBe(404);
  });

  it("runs the translation for a caller the rule allows", async () => {
    answering([MINE]);

    const response = await handler.handle(request());

    expect(runner.run).toHaveBeenCalledWith("run-1");
    expect(response.status).toBe(204);
  });
});
