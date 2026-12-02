import { describe, it, expect, vi, beforeEach } from "vitest";
import type { CollectionSlug, Payload, PayloadRequest } from "payload";
import { RunTranslationHandler } from "./handler.js";
import type { TaskRunnerFactory, TaskRunner, Task } from "../../modules/task-runner/index.js";

const readableDocument = () =>
  ({ find: vi.fn().mockResolvedValue({ docs: [{ id: "doc-1" }] }) }) as unknown as Payload;

const jobsOfReadableDocument = (ids: string[]) =>
  ids.map((id) => ({ id, input: { collectionSlug: "posts", collectionId: "doc-1" } }) as Task);

describe("RunTranslationHandler", () => {
  let handler: RunTranslationHandler;
  let mockTaskRunner: TaskRunner;
  let mockTaskRunnerFactory: TaskRunnerFactory;

  const createMockRequest = (params: Record<string, string> = {}): PayloadRequest =>
    ({
      payload: readableDocument(),
      user: { id: "editor" },
      routeParams: params,
    }) as unknown as PayloadRequest;

  beforeEach(() => {
    mockTaskRunner = {
      enqueue: vi.fn(),
      cancel: vi.fn(),
      run: vi.fn().mockResolvedValue({ success: true }),
      findByCollection: vi
        .fn()
        .mockResolvedValue(
          jobsOfReadableDocument([
            "task-123",
            "task-456",
            "non-existent",
            "completed-task",
            "running-task",
          ])
        ),
    };

    mockTaskRunnerFactory = {
      create: vi.fn().mockReturnValue(mockTaskRunner),
    };

    handler = new RunTranslationHandler(
      { availableCollections: new Set(["posts" as CollectionSlug]) },
      mockTaskRunnerFactory
    );
  });

  describe("validation", () => {
    it("returns validation error for missing id", async () => {
      const req = createMockRequest({});

      const response = await handler.handle(req);

      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.message).toBe("Validation error");
    });

    it("returns validation error for empty id", async () => {
      const req = createMockRequest({ id: "" });

      const response = await handler.handle(req);

      expect(response.status).toBe(400);
    });
  });

  describe("success responses", () => {
    it("returns 204 on successful run", async () => {
      (mockTaskRunner.run as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: true,
      });

      const req = createMockRequest({ id: "task-123" });
      const response = await handler.handle(req);

      expect(response.status).toBe(204);
      expect(response.body).toBeNull();
    });

    it("calls runner.run with correct task id", async () => {
      const req = createMockRequest({ id: "task-456" });

      await handler.handle(req);

      expect(mockTaskRunner.run).toHaveBeenCalledWith("task-456");
    });

    it("creates task runner with request payload", async () => {
      const req = createMockRequest({ id: "task-123" });
      const mockPayload = req.payload;

      await handler.handle(req);

      expect(mockTaskRunnerFactory.create).toHaveBeenCalledWith(mockPayload);
    });
  });

  describe("error responses", () => {
    it("returns 404 when task not found", async () => {
      (mockTaskRunner.run as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: false,
        error: "not_found",
      });

      const req = createMockRequest({ id: "non-existent" });
      const response = await handler.handle(req);

      expect(response.status).toBe(404);
      const body = await response.json();
      expect(body.message).toBe("Queued task not found");
    });

    it("returns 404 when task already completed", async () => {
      (mockTaskRunner.run as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: false,
        error: "already_completed",
      });

      const req = createMockRequest({ id: "completed-task" });
      const response = await handler.handle(req);

      expect(response.status).toBe(404);
      const body = await response.json();
      expect(body.message).toBe("Queued task not found");
    });

    it("returns 429 when task is already running", async () => {
      (mockTaskRunner.run as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: false,
        error: "already_running",
      });

      const req = createMockRequest({ id: "running-task" });
      const response = await handler.handle(req);

      expect(response.status).toBe(429);
      const body = await response.json();
      expect(body.message).toBe("Translation task is already in progress");
    });
  });
});
