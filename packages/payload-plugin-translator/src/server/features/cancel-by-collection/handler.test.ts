import { describe, it, expect, vi, beforeEach } from "vitest";
import type { CollectionSlug } from "payload";
import { CancelByCollectionHandler } from "./handler.js";
import type { TaskRunnerFactory, TaskRunner, Task } from "../../modules/task-runner/index.js";
import { guardManaging, panelArgs, respond } from "../_lib/__tests__/panelHarness.js";
import {
  OTHER_USER,
  accessWith,
  allow,
  everyDocumentExists,
} from "../_lib/__tests__/jobFixtures.js";
import { EDITOR } from "../_lib/__tests__/panelHarness.js";
import { asRequester } from "../../shared/payload/RequestScope.shapes.js";

const OWN = asRequester(EDITOR.id, EDITOR.collection);

const everyDocumentIsVisible = () =>
  vi.fn(async (args: { where?: { id?: { in?: string[] } } }) => ({
    docs: (args.where?.id?.in ?? []).map((id) => ({ id })),
  }));

describe("CancelByCollectionHandler", () => {
  let handler: CancelByCollectionHandler;
  let mockTaskRunner: TaskRunner;
  let mockTaskRunnerFactory: TaskRunnerFactory;
  let visibleCaller: { can: ReturnType<typeof vi.fn>; find: ReturnType<typeof vi.fn> };

  const createMockTask = (overrides: Partial<Task> = {}): Task => ({
    id: "task-123",
    status: "pending",
    input: {
      collectionSlug: "posts" as CollectionSlug,
      collectionId: "doc-123",
      sourceLng: "en",
      targetLng: "de",
      strategy: "overwrite",
      publishOnTranslation: false,
    },
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T01:00:00Z",
    cancelled: false,
    requester: OWN,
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
          system: everyDocumentExists as never,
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
      cancel: vi.fn().mockResolvedValue(undefined),
      run: vi.fn(),
      findByIds: vi.fn().mockResolvedValue([]),
      findByCollection: vi.fn().mockResolvedValue([]),
    } as TaskRunner;

    mockTaskRunnerFactory = {
      create: vi.fn().mockReturnValue(mockTaskRunner),
    };

    handler = new CancelByCollectionHandler({
      access: accessWith(),
      taskRunnerFactory: mockTaskRunnerFactory,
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

  describe("no tasks to cancel", () => {
    it("returns 204 when no tasks exist for collection", async () => {
      (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue([]);

      const req = createMockRequest({ collection_slug: "posts" });
      const response = await handle(req);

      expect(response.status).toBe(204);
      expect(response.status).toBe(204);
    });

    it("returns 204 when all tasks are running (not pending)", async () => {
      const tasks = [
        createMockTask({ id: "task-1", status: "running" }),
        createMockTask({ id: "task-2", status: "running" }),
      ];
      (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue(tasks);

      const req = createMockRequest({ collection_slug: "posts" });
      const response = await handle(req);

      expect(response.status).toBe(204);
      expect(mockTaskRunner.cancel).not.toHaveBeenCalled();
    });
  });

  describe("cancelling queued jobs", () => {
    it("cancels every queued job and leaves the one in flight alone", async () => {
      const tasks = [
        createMockTask({ id: "task-1", status: "pending" }),
        createMockTask({ id: "task-2", status: "running" }),
        createMockTask({ id: "task-3", status: "pending" }),
      ];
      (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue(tasks);

      const req = createMockRequest({ collection_slug: "posts" });
      const response = await handle(req);

      expect(await response.json()).toEqual({ data: { cancelled: 2 } });
      expect(mockTaskRunner.cancel).toHaveBeenCalledWith(["task-1", "task-3"]);
    });

    it("cancels a job waiting to retry after a failure", async () => {
      const tasks = [
        createMockTask({ id: "task-1", status: "completed" }),
        createMockTask({ id: "task-1", status: "failed" }),
      ];
      (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue(tasks);

      const req = createMockRequest({ collection_slug: "posts" });
      await handle(req);

      expect(mockTaskRunner.cancel).toHaveBeenCalledWith(["task-1"]);
    });

    it("names each job once, however many locale rows it has", async () => {
      const tasks = [
        createMockTask({ id: "task-1", status: "pending" }),
        createMockTask({ id: "task-1", status: "pending" }),
      ];
      (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue(tasks);

      await handle(createMockRequest({ collection_slug: "posts" }));

      expect(mockTaskRunner.cancel).toHaveBeenCalledWith(["task-1"]);
    });

    it("calls findByCollection with correct collection slug", async () => {
      const req = createMockRequest({ collection_slug: "pages" });

      await handle(req);

      expect(mockTaskRunner.findByCollection).toHaveBeenCalledWith("pages", {
        excludeCompleted: true,
      });
    });
  });

  describe("whose jobs a bulk cancel reaches", () => {
    it("leaves other users' jobs alone for a caller who does not manage jobs", async () => {
      (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue([
        createMockTask({ id: "mine" }),
        createMockTask({ id: "theirs", requester: OTHER_USER }),
      ]);

      await handle(createMockRequest({ collection_slug: "posts" }));

      expect(mockTaskRunner.cancel).toHaveBeenCalledWith(["mine"]);
    });

    it("leaves jobs on documents the caller cannot edit alone", async () => {
      visibleCaller.can.mockImplementation(
        async (_op: string, { id }: { id: string }) => id === "doc-1"
      );
      (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue([
        createMockTask({
          id: "editable",
          input: { ...createMockTask().input, collectionId: "doc-1" },
        }),
        createMockTask({
          id: "locked",
          input: { ...createMockTask().input, collectionId: "doc-2" },
        }),
      ]);

      await handle(createMockRequest({ collection_slug: "posts" }));

      expect(mockTaskRunner.cancel).toHaveBeenCalledWith(["editable"]);
    });

    it("cancels other users' jobs for a caller who manages jobs", async () => {
      handler = new CancelByCollectionHandler({
        access: accessWith({ manageJobs: allow }),
        taskRunnerFactory: mockTaskRunnerFactory,
        guard: guardManaging("posts"),
      });
      (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue([
        createMockTask({ id: "theirs", requester: OTHER_USER }),
      ]);

      await handle(createMockRequest({ collection_slug: "posts" }));

      expect(mockTaskRunner.cancel).toHaveBeenCalledWith(["theirs"]);
    });
  });
});
