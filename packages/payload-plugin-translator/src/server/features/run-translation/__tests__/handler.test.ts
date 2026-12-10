import { storedKeyOf } from "../../../../core/domain/document-address/index.js";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { type Payload, type PayloadRequest, type CollectionSlug } from "payload";

import type { TaskRunnerFactory, TaskRunner } from "../../../modules/task-runner/index.js";
import {
  runRow,
  storeDouble,
  type RunRecordStoreDouble,
} from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";

vi.mock("../../../shared/access/refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

const { RunTranslationHandler } = await import("../handler.js");

const AVAILABLE = {
  managed: {
    collections: new Set<CollectionSlug>(["posts" as CollectionSlug]),
    globals: new Set<string>(),
  },
  mayManageJobs: async () => true,
};

describe("RunTranslationHandler", () => {
  let handler: InstanceType<typeof RunTranslationHandler>;
  let mockTaskRunner: TaskRunner;
  let mockTaskRunnerFactory: TaskRunnerFactory;
  let runs: RunRecordStoreDouble;

  const createMockRequest = (params: Record<string, string> = {}): PayloadRequest =>
    ({
      payload: {
        config: { localization: { defaultLocale: "en", locales: ["en", "de"] } },
        collections: {},
        findByID: async () => ({ id: "d1" }),
      } as unknown as Payload,
      routeParams: params,
    }) as unknown as PayloadRequest;

  beforeEach(() => {
    mockTaskRunner = {
      enqueue: vi.fn(),
      stop: vi.fn(),
      run: vi.fn().mockResolvedValue({ success: true }),
    };

    mockTaskRunnerFactory = {
      create: vi.fn().mockReturnValue(mockTaskRunner),
      capabilities: { stop: true, run: true },
      report: vi.fn(),
    };

    runs = storeDouble({
      findByDocument: vi.fn().mockResolvedValue([
        runRow({
          handle: "task-456",
          collectionSlug: "posts",
          collectionId: "42",
          requesterId: "anna",
          requesterCollection: "users",
        }),
      ]),
    });

    handler = new RunTranslationHandler(AVAILABLE, mockTaskRunnerFactory, () => runs);
  });

  describe("what the address must name", () => {
    it("refuses a request naming no document", async () => {
      const response = await handler.handle(createMockRequest({ collection_slug: "posts" }));

      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.message).toBe("Validation error");
    });

    it("refuses an empty document id", async () => {
      const response = await handler.handle(
        createMockRequest({ collection_slug: "posts", collection_id: "" })
      );

      expect(response.status).toBe(400);
    });

    it("refuses a collection the plugin does not translate", async () => {
      const response = await handler.handle(
        createMockRequest({ collection_slug: "invoices", collection_id: "42" })
      );

      expect(response.status).toBe(400);
      expect(mockTaskRunner.run).not.toHaveBeenCalled();
    });

    it("answers 404 for a document with no live run, rather than succeeding quietly", async () => {
      runs.findByDocument.mockResolvedValue([]);

      const response = await handler.handle(
        createMockRequest({ collection_slug: "posts", collection_id: "99" })
      );

      expect(response.status).toBe(404);
      expect(mockTaskRunner.run).not.toHaveBeenCalled();
    });

    it("reaches a run that has already settled, because Retry is offered on one that failed", async () => {
      runs.findByDocument.mockResolvedValue([
        runRow({
          handle: "spent-run",
          collectionSlug: "posts",
          collectionId: "42",
          requesterId: "anna",
          requesterCollection: "users",
          settledAt: "2026-11-17T10:00:00.000Z",
          outcome: "failed",
        }),
      ]);

      const response = await handler.handle(
        createMockRequest({ collection_slug: "posts", collection_id: "42" })
      );

      expect(response.status).toBe(204);
      expect(mockTaskRunner.run).toHaveBeenCalledWith("spent-run");
    });
  });

  describe("success responses", () => {
    it("returns 204 on successful run", async () => {
      (mockTaskRunner.run as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: true,
      });

      const req = createMockRequest({ collection_slug: "posts", collection_id: "42" });
      const response = await handler.handle(req);

      expect(response.status).toBe(204);
      expect(response.body).toBeNull();
    });

    it("runs the handle the record holds for that document, which the caller never names", async () => {
      const req = createMockRequest({ collection_slug: "posts", collection_id: "42" });

      await handler.handle(req);

      expect(runs.findByDocument).toHaveBeenCalledWith(
        storedKeyOf({ kind: "collection", collection: "posts", id: "42" })
      );
      expect(mockTaskRunner.run).toHaveBeenCalledWith("task-456");
    });

    it("creates task runner with request payload", async () => {
      const mockPayload = {
        config: { localization: { defaultLocale: "en", locales: ["en", "de"] } },
        collections: {},
        findByID: async () => ({ id: "d1" }),
      } as unknown as Payload;
      const req = createMockRequest({ collection_slug: "posts", collection_id: "42" });
      (req as any).payload = mockPayload;

      await handler.handle(req);

      expect(mockTaskRunnerFactory.create).toHaveBeenCalledWith(mockPayload);
    });
  });

  describe("error responses", () => {
    it("returns 429 when task is already running", async () => {
      (mockTaskRunner.run as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: false,
        error: "already_running",
      });

      const req = createMockRequest({ collection_slug: "posts", collection_id: "42" });
      const response = await handler.handle(req);

      expect(response.status).toBe(429);
      const body = await response.json();
      expect(body.message).toBe("Translation task is already in progress");
    });
  });

  describe("when the runner finds no job to run", () => {
    const LOST_JOB = "This run has lost its job — cancel it, then start the translation again.";
    const NO_RETRY = "This run can no longer be retried — start the translation again.";
    const row = (over: Parameters<typeof runRow>[0] = {}) =>
      runRow({
        handle: "task-456",
        collectionSlug: "posts",
        collectionId: "42",
        requesterId: "anna",
        requesterCollection: "users",
        ...over,
      });
    const settled = { settledAt: "2026-10-27T10:02:00.000Z" };
    const delivered = {
      outcome: "delivered" as const,
      startedAt: "2026-10-27T10:01:00.000Z",
      ...settled,
    };
    const failed = { outcome: "failed" as const, ...settled };
    const running = { startedAt: "2026-10-27T10:01:00.000Z" };

    type Case = {
      name: string;
      error: "not_found" | "already_completed";
      before: object[];
      after: object[];
      status: number;
      message?: string;
    };
    const cases: Case[] = [
      { name: "one running", error: "not_found", before: [{}], after: [running], status: 204 },
      {
        name: "all delivered",
        error: "already_completed",
        before: [delivered],
        after: [delivered],
        status: 204,
      },
      {
        name: "pending before, delivered after (the race)",
        error: "not_found",
        before: [{}],
        after: [delivered],
        status: 204,
      },
      {
        name: "all pending (the job is deleted)",
        error: "not_found",
        before: [{}, { targetLng: "fr" }],
        after: [{}, { targetLng: "fr" }],
        status: 409,
        message: LOST_JOB,
      },
      {
        name: "failed and pending",
        error: "not_found",
        before: [{}],
        after: [failed, { targetLng: "fr" }],
        status: 409,
        message: LOST_JOB,
      },
      {
        name: "one failed, one delivered",
        error: "not_found",
        before: [{}],
        after: [failed, { targetLng: "fr", ...delivered }],
        status: 409,
        message: NO_RETRY,
      },
      {
        name: "two failed",
        error: "not_found",
        before: [{}],
        after: [failed, { targetLng: "fr", ...failed }],
        status: 409,
        message: NO_RETRY,
      },
      {
        name: "all cancelled",
        error: "not_found",
        before: [{}],
        after: [{ outcome: "cancelled" as const, ...settled }],
        status: 204,
      },
    ];

    it.each(cases)("with rows after: $name, answers the status the stored run shows", async (c) => {
      (mockTaskRunner.run as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: false,
        error: c.error,
      });
      runs.findByDocument
        .mockResolvedValueOnce(c.before.map((over) => row(over)))
        .mockResolvedValueOnce(c.after.map((over) => row(over)));

      const response = await handler.handle(
        createMockRequest({ collection_slug: "posts", collection_id: "42" })
      );

      expect(response.status).toBe(c.status);
      if (c.message) expect((await response.json()).message).toBe(c.message);
    });

    it("keeps only the rows of the run it asked the runner about", async () => {
      (mockTaskRunner.run as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: false,
        error: "not_found",
      });
      runs.findByDocument
        .mockResolvedValueOnce([row()])
        .mockResolvedValueOnce([row({ handle: "newer", ...failed }), row({ ...delivered })]);

      const response = await handler.handle(
        createMockRequest({ collection_slug: "posts", collection_id: "42" })
      );

      expect(response.status).toBe(204);
    });

    it("answers 404 when the document has no run row", async () => {
      runs.findByDocument.mockResolvedValue([]);

      const response = await handler.handle(
        createMockRequest({ collection_slug: "posts", collection_id: "42" })
      );

      expect(response.status).toBe(404);
    });
  });

  describe("a runner that cannot start a run on demand", () => {
    it("is answered rather than called, although this route is not registered for one", async () => {
      const cannotRun = { enqueue: vi.fn() } as unknown as TaskRunner;
      const handlerOnACannotRunRunner = new RunTranslationHandler(
        AVAILABLE,
        {
          create: vi.fn().mockReturnValue(cannotRun),
          capabilities: { stop: false, run: false },
          report: vi.fn(),
        },
        () => runs
      );

      const response = await handlerOnACannotRunRunner.handle(
        createMockRequest({ collection_slug: "posts", collection_id: "42" })
      );

      expect(response.status).toBe(501);
    });
  });
});
