import { describe, it, expect, vi, beforeEach } from "vitest";
import type { CollectionSlug } from "payload";
import { GetCollectionStatusHandler } from "./handler.js";
import type { TaskRunnerFactory, TaskRunner, Task } from "../../modules/task-runner/index.js";
import { guardManaging, panelArgs, respond } from "../_lib/__tests__/panelHarness.js";

const everyDocumentIsVisible = () =>
  vi.fn(async (args: { where?: { id?: { in?: string[] } } }) => ({
    docs: (args.where?.id?.in ?? []).map((id) => ({ id })),
  }));

describe("GetCollectionStatusHandler", () => {
  let handler: GetCollectionStatusHandler;
  let mockTaskRunner: TaskRunner;
  let mockTaskRunnerFactory: TaskRunnerFactory;
  let visibleCaller: { can: ReturnType<typeof vi.fn>; find: ReturnType<typeof vi.fn> };

  const createMockTask = ({
    targetLng = "de",
    collectionId = "doc-123",
    ...overrides
  }: Partial<Task> & { targetLng?: string; collectionId?: string } = {}): Task => ({
    id: "task-123",
    status: "completed",
    input: {
      collectionSlug: "posts" as CollectionSlug,
      collectionId,
      sourceLng: "en",
      targetLng,
      strategy: "overwrite",
      publishOnTranslation: false,
    },
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T01:00:00Z",
    completedAt: "2024-01-01T01:00:00Z",
    cancelled: false,
    ...overrides,
  });

  const createMockRequest = (params: Record<string, string> = {}) => params;

  const handle = async (params: Record<string, string>, payload: unknown = {}) => {
    const answer = await respond(() =>
      handler.handle(
        panelArgs({
          params,
          input: params as never,
          caller: visibleCaller as never,
          req: { payload } as never,
        })
      )
    );
    return { status: answer.status, json: async () => answer.body };
  };

  beforeEach(() => {
    visibleCaller = { can: vi.fn(async () => true), find: everyDocumentIsVisible() };
    mockTaskRunner = {
      enqueue: vi.fn(),
      cancel: vi.fn(),
      run: vi.fn(),
      findByIds: vi.fn().mockResolvedValue([]),
      findByCollection: vi.fn().mockResolvedValue([]),
    } as TaskRunner;

    mockTaskRunnerFactory = {
      create: vi.fn().mockReturnValue(mockTaskRunner),
    };

    handler = new GetCollectionStatusHandler({
      taskRunnerFactory: mockTaskRunnerFactory,
      failedWindowMs: 3 * 24 * 60 * 60 * 1000,
      guard: guardManaging("posts", "pages"),
    });
  });

  describe("collection availability", () => {
    it("returns bad request for unavailable collection", async () => {
      const req = createMockRequest({ collection_slug: "users" });

      const response = await handle(req);

      expect(response.status).toBe(400);
    });
  });

  describe("success responses", () => {
    it("returns empty docs array when no tasks exist", async () => {
      (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue([]);

      const req = createMockRequest({ collection_slug: "posts" });
      const response = await handle(req);

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.data).toEqual({ docs: [], failed_window_ms: 259_200_000 });
    });

    it("asks which documents are visible once, not once per row", async () => {
      const { find } = visibleCaller;
      const req = createMockRequest({ collection_slug: "posts" });
      (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue([
        createMockTask({ id: "t1" }),
        createMockTask({ id: "t2" }),
        createMockTask({ id: "t3" }),
      ]);

      await handle(req);

      expect(
        find,
        "Payload folds a read rule into the query, so three rows cost one question, not three"
      ).toHaveBeenCalledTimes(1);
    });

    it("returns task statuses for all documents in collection", async () => {
      const tasks = [
        createMockTask({ id: "run-1", status: "completed", targetLng: "de" }),
        createMockTask({ id: "run-1", status: "pending", targetLng: "fr" }),
        createMockTask({ id: "run-2", status: "running", targetLng: "de", collectionId: "doc-9" }),
      ];
      (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue(tasks);

      const req = createMockRequest({ collection_slug: "posts" });
      const response = await handle(req);

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(
        body.data.docs,
        "two of these share a run, so the handle alone cannot tell them apart"
      ).toEqual([
        { id: "run-1", status: "completed", collection_id: "doc-123", target_lng: "de" },
        { id: "run-1", status: "pending", collection_id: "doc-123", target_lng: "fr" },
        { id: "run-2", status: "running", collection_id: "doc-9", target_lng: "de" },
      ]);
    });

    it("calls findByCollection with correct collection slug", async () => {
      const req = createMockRequest({ collection_slug: "pages" });

      await handle(req);

      expect(
        mockTaskRunner.findByCollection,
        "the panel asks what the collection is doing: work in flight, plus failures recent enough to act on"
      ).toHaveBeenCalledWith("pages", {
        excludeCompleted: true,
        excludeGivenUpBefore: expect.any(Date),
      });
    });
  });
});
