import { describe, it, expect, vi, beforeEach } from "vitest";
import type { CollectionSlug } from "payload";
import { GetDocumentStatusHandler } from "./handler.js";
import type { TaskRunnerFactory, TaskRunner, Task } from "../../modules/task-runner/index.js";
import { EDITOR, guardManaging, panelArgs, respond } from "../_lib/__tests__/panelHarness.js";
import { OTHER_USER, accessWith, everyDocumentExists } from "../_lib/__tests__/jobFixtures.js";
import { asRequester } from "../../shared/payload/RequestScope.shapes.js";

import { GENERIC_TRANSLATION_ERROR } from "../../shared/index.js";

const everyDocumentIsVisible = () =>
  vi.fn(async (args: { where?: { id?: { in?: string[] } } }) => ({
    docs: (args.where?.id?.in ?? []).map((id) => ({ id })),
  }));

describe("GetDocumentStatusHandler", () => {
  let handler: GetDocumentStatusHandler;
  let mockTaskRunner: TaskRunner;
  let mockTaskRunnerFactory: TaskRunnerFactory;
  let visibleCaller: { can: ReturnType<typeof vi.fn>; find: ReturnType<typeof vi.fn> };

  const createMockTask = (overrides: Partial<Task> = {}): Task => ({
    id: "task-123",
    status: "completed",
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
      cancel: vi.fn(),
      run: vi.fn(),
      findByIds: vi.fn().mockResolvedValue([]),
      findByCollection: vi.fn().mockResolvedValue([]),
    } as TaskRunner;

    mockTaskRunnerFactory = {
      create: vi.fn().mockReturnValue(mockTaskRunner),
    };

    handler = new GetDocumentStatusHandler({
      access: accessWith(),
      taskRunnerFactory: mockTaskRunnerFactory,
      guard: guardManaging("posts", "pages"),
    });
  });

  describe("collection availability", () => {
    it("returns bad request for unavailable collection", async () => {
      const req = createMockRequest({
        collection_slug: "users",
        collection_id: "doc-123",
      });

      const response = await handle(req);

      expect(response.status).toBe(400);
    });
  });

  describe("success responses", () => {
    it("returns one task status entry per document, wrapped in an array", async () => {
      const task = createMockTask();
      (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue([task]);

      const req = createMockRequest({
        collection_slug: "posts",
        collection_id: "doc-123",
      });
      const response = await handle(req);

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.data).toHaveLength(1);
      expect(body.data[0]).toMatchObject({
        id: "task-123",
        status: "completed",
        input: {
          collection: {
            relationTo: "posts",
            value: "doc-123",
          },
          source_lng: "en",
          target_lng: "de",
        },
      });
    });

    it("returns one entry per target locale, keeping the latest job per locale", async () => {
      // Two locales, and a superseded older job for `de` — the reduction keeps the newest per locale.
      const deOld = createMockTask({
        id: "de-old",
        input: { ...createMockTask().input, targetLng: "de" },
        createdAt: "2024-01-01T00:00:00Z",
        status: "failed",
      });
      const deNew = createMockTask({
        id: "de-new",
        input: { ...createMockTask().input, targetLng: "de" },
        createdAt: "2024-01-02T00:00:00Z",
        status: "running",
      });
      const fr = createMockTask({
        id: "fr-1",
        input: { ...createMockTask().input, targetLng: "fr" },
        createdAt: "2024-01-01T12:00:00Z",
        status: "pending",
      });
      (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue([
        deOld,
        deNew,
        fr,
      ]);

      const req = createMockRequest({ collection_slug: "posts", collection_id: "doc-123" });
      const body = await (await handle(req)).json();

      const byLocale = Object.fromEntries(
        (body.data as Array<{ id: string; status: string; input: { target_lng: string } }>).map(
          (job) => [job.input.target_lng, job]
        )
      );
      expect(Object.keys(byLocale).sort()).toEqual(["de", "fr"]);
      expect(byLocale.de).toMatchObject({ id: "de-new", status: "running" });
      expect(byLocale.fr).toMatchObject({ id: "fr-1", status: "pending" });
    });

    it("returns an empty array when no task exists", async () => {
      (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue([]);

      const req = createMockRequest({
        collection_slug: "posts",
        collection_id: "doc-123",
      });
      const response = await handle(req);

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.data).toEqual([]);
    });

    it("calls findByCollection with correct parameters", async () => {
      const req = createMockRequest({
        collection_slug: "posts",
        collection_id: "doc-456",
      });

      await handle(req);

      expect(mockTaskRunner.findByCollection).toHaveBeenCalledWith("posts", {
        documentIds: ["doc-456"],
      });
    });
  });

  describe("whether the caller may run or cancel each job", () => {
    it("says no for a job another user queued when the caller does not manage jobs", async () => {
      (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue([
        createMockTask({ status: "pending", requester: OTHER_USER }),
      ]);

      const body = await (
        await handle(createMockRequest({ collection_slug: "posts", collection_id: "doc-123" }))
      ).json();

      expect(body.data[0].can_manage).toBe(false);
    });

    it("says yes for the caller's own job on a document they may edit", async () => {
      (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue([
        createMockTask({ status: "pending", requester: asRequester(EDITOR.id, EDITOR.collection) }),
      ]);

      const body = await (
        await handle(createMockRequest({ collection_slug: "posts", collection_id: "doc-123" }))
      ).json();

      expect(body.data[0].can_manage).toBe(true);
    });
  });

  describe("task status transformation", () => {
    it("includes error information when present", async () => {
      const task = createMockTask({
        status: "failed",
        error: { message: "Translation failed" },
      });
      (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue([task]);

      const req = createMockRequest({
        collection_slug: "posts",
        collection_id: "doc-123",
      });
      const response = await handle(req);

      const body = await response.json();
      expect(body.data[0].status).toBe("failed");
      expect(body.data[0].error).toEqual({ message: "Translation failed" });
    });

    it("does not leak the raw error to the client in production", async () => {
      vi.stubEnv("NODE_ENV", "production");
      try {
        const task = createMockTask({
          status: "failed",
          error: { message: "401 Incorrect API key provided: sk-proj-abc123" },
        });
        (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue([task]);

        const req = createMockRequest({
          collection_slug: "posts",
          collection_id: "doc-123",
        });
        const body = await (await handle(req)).json();

        expect(body.data[0].error).toEqual({ message: GENERIC_TRANSLATION_ERROR });
        expect(JSON.stringify(body)).not.toContain("sk-proj");
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it("includes cancelled flag", async () => {
      const task = createMockTask({ cancelled: true });
      (mockTaskRunner.findByCollection as ReturnType<typeof vi.fn>).mockResolvedValue([task]);

      const req = createMockRequest({
        collection_slug: "posts",
        collection_id: "doc-123",
      });
      const response = await handle(req);

      const body = await response.json();
      expect(body.data[0].cancelled).toBe(true);
    });
  });
});
