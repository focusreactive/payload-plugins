import { describe, it, expect, vi, beforeEach } from "vitest";
import type { CollectionSlug, Payload, PayloadRequest } from "payload";
import { CancelHandler } from "./handler.js";
import type { Task, TaskRunner, TaskRunnerFactory } from "../../modules/task-runner/index.js";

const readableDocument = () =>
  ({ find: vi.fn().mockResolvedValue({ docs: [{ id: "doc-1" }] }) }) as unknown as Payload;

const jobsOfReadableDocument = (ids: string[]) =>
  ids.map((id) => ({ id, input: { collectionSlug: "posts", collectionId: "doc-1" } }) as Task);

describe("CancelHandler", () => {
  let handler: CancelHandler;
  let mockTaskRunner: TaskRunner;
  let mockTaskRunnerFactory: TaskRunnerFactory;

  const createMockRequest = (body: unknown): PayloadRequest =>
    ({
      payload: readableDocument(),
      user: { id: "editor" },
      json: vi.fn().mockResolvedValue(body),
    }) as unknown as PayloadRequest;

  beforeEach(() => {
    mockTaskRunner = {
      enqueue: vi.fn(),
      cancel: vi.fn().mockResolvedValue(undefined),
      run: vi.fn(),
      findByCollection: vi
        .fn()
        .mockResolvedValue(
          jobsOfReadableDocument(["task-1", "task-2", "task-3", "1", "2", "uuid-abc"])
        ),
    };

    mockTaskRunnerFactory = {
      create: vi.fn().mockReturnValue(mockTaskRunner),
    };

    handler = new CancelHandler(
      { availableCollections: new Set(["posts" as CollectionSlug]) },
      mockTaskRunnerFactory
    );
  });

  describe("validation", () => {
    it("returns validation error for missing ids", async () => {
      const req = createMockRequest({});

      const response = await handler.handle(req);

      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.message).toBe("Validation error");
    });

    it("returns validation error for non-array ids", async () => {
      const req = createMockRequest({ ids: "not-an-array" });

      const response = await handler.handle(req);

      expect(response.status).toBe(400);
    });

    it("returns validation error for empty ids array", async () => {
      const req = createMockRequest({ ids: [] });

      const response = await handler.handle(req);

      expect(response.status).toBe(400);
    });
  });

  describe("success responses", () => {
    it("cancels tasks and returns 204", async () => {
      const req = createMockRequest({ ids: ["task-1", "task-2"] });

      const response = await handler.handle(req);

      expect(response.status).toBe(204);
      expect(response.body).toBeNull();
    });

    it("calls runner.cancel with provided ids", async () => {
      const req = createMockRequest({ ids: ["task-1", "task-2", "task-3"] });

      await handler.handle(req);

      expect(mockTaskRunner.cancel).toHaveBeenCalledWith(["task-1", "task-2", "task-3"]);
    });

    it("coerces numeric ids to strings (autoincrement DB ids)", async () => {
      // Admin client sends `{ ids: [1, 2] }` when the underlying DB uses
      // integer autoincrement (SQLite default). Schema must accept and
      // coerce, not reject with 400.
      const req = createMockRequest({ ids: [1, 2] });

      const response = await handler.handle(req);

      expect(response.status).toBe(204);
      expect(mockTaskRunner.cancel).toHaveBeenCalledWith(["1", "2"]);
    });

    it("accepts a mix of numeric and string ids", async () => {
      const req = createMockRequest({ ids: [1, "uuid-abc"] });

      const response = await handler.handle(req);

      expect(response.status).toBe(204);
      expect(mockTaskRunner.cancel).toHaveBeenCalledWith(["1", "uuid-abc"]);
    });

    it("creates task runner with request payload", async () => {
      const req = createMockRequest({ ids: ["task-1"] });
      const mockPayload = req.payload;

      await handler.handle(req);

      expect(mockTaskRunnerFactory.create).toHaveBeenCalledWith(mockPayload);
    });
  });
});
