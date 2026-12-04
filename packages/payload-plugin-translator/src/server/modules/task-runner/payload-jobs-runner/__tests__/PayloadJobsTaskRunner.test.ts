import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Payload, CollectionSlug } from "payload";
import { PayloadJobsTaskRunner } from "../PayloadJobsTaskRunner.js";
import type { PayloadJobsRunnerConfig } from "../config.js";
import type { PayloadJob } from "../store/types.js";
import type { TaskInput } from "../../types.js";
import { asRequester } from "../../../../shared/payload/RequestScope.shapes.js";

vi.mock("payload", async (importOriginal) => ({
  ...(await importOriginal<typeof import("payload")>()),
  createLocalReq: (await import("../../../../shared/payload/__tests__/fakeLocalReq.js"))
    .fakeLocalReq,
}));

const testContext = {
  handler: vi.fn().mockResolvedValue(undefined),
  collections: [],
  report: vi.fn().mockResolvedValue(undefined),
};

describe("PayloadJobsTaskRunner", () => {
  let mockPayload: {
    find: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    db: { updateOne: ReturnType<typeof vi.fn> };
    config: { jobs?: { enableConcurrencyControl?: boolean } };
    jobs: {
      queue: ReturnType<typeof vi.fn>;
      cancel: ReturnType<typeof vi.fn>;
      run: ReturnType<typeof vi.fn>;
      runByID: ReturnType<typeof vi.fn>;
    };
  };
  let config: PayloadJobsRunnerConfig;
  let runner: PayloadJobsTaskRunner;

  beforeEach(() => {
    mockPayload = {
      find: vi.fn().mockResolvedValue({ docs: [] }),
      delete: vi.fn().mockResolvedValue(undefined),
      update: vi.fn().mockResolvedValue({ docs: [] }),
      db: { updateOne: vi.fn().mockResolvedValue(undefined) },
      config: { jobs: {} },
      jobs: {
        queue: vi.fn().mockResolvedValue(undefined),
        cancel: vi.fn().mockResolvedValue(undefined),
        run: vi
          .fn()
          .mockResolvedValue({ jobStatus: { "job-123": {} }, remainingJobsFromQueried: 0 }),
        // kept only so tests can assert run() never falls back to the broken
        // runByID id-path — production code does not call it.
        runByID: vi.fn().mockResolvedValue(undefined),
      },
    };
    config = {
      taskName: "translate_document",
      workflowName: "translate_document_locales",
      queueName: "translations",
      jobsCollection: "payload-jobs",
      autoRun: {
        cron: "* * * * *",
        limit: 50,
      },
      staleJobTimeoutMs: 300_000,
    };
    runner = new PayloadJobsTaskRunner(mockPayload as unknown as Payload, config, testContext);
  });

  const createInput = (overrides: Partial<TaskInput> = {}): TaskInput => ({
    collectionSlug: "posts" as CollectionSlug,
    collectionId: "doc-123",
    sourceLng: "en",
    targetLng: "de",
    strategy: "overwrite",
    publishOnTranslation: false,
    ...overrides,
  });

  const createJob = (overrides: Partial<PayloadJob> = {}): PayloadJob => ({
    id: "job-123",
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T00:00:00Z",
    input: {
      collection: { relationTo: "posts" as CollectionSlug, value: "doc-123" },
      source_lng: "en",
      target_lng: "de",
      strategy: "overwrite",
    },
    ...overrides,
  });

  /** A live workflow job whose settings match `createInput()`'s, so `pickHost` accepts it. */
  const createLiveJob = (overrides: Partial<PayloadJob> = {}): PayloadJob =>
    createJob({
      input: {
        collection_slug: "posts",
        collection_id: "doc-123",
        source_lng: "en",
        strategy: "overwrite",
        publish_on_translation: false,
        target_lngs: ["de"],
      },
      ...overrides,
    });

  describe("enqueue", () => {
    it("reads only unfinished jobs when planning an enqueue", async () => {
      await runner.enqueue([createInput()]);

      const whereArg = mockPayload.find.mock.calls[0][0].where;
      expect(whereArg).toEqual({
        and: [
          {
            or: [
              { workflowSlug: { equals: "translate_document_locales" } },
              { taskSlug: { equals: "translate_document" } },
            ],
          },
          { completedAt: { exists: false } },
        ],
      });
    });

    it("queues one workflow per document, carrying its locales", async () => {
      await runner.enqueue([createInput({ targetLng: "de" }), createInput({ targetLng: "fr" })]);

      expect(mockPayload.jobs.queue).toHaveBeenCalledTimes(1);
      expect(mockPayload.jobs.queue).toHaveBeenCalledWith({
        workflow: "translate_document_locales",
        queue: "translations",
        waitUntil: undefined,
        input: {
          collection_slug: "posts",
          collection_id: "doc-123",
          source_lng: "en",
          target_lngs: ["de", "fr"],
          strategy: "overwrite",
          publish_on_translation: false,
          requester_id: null,
          requester_collection: null,
        },
        req: {},
      });
    });

    // The other half of the round trip `requesterRoundTrip.test.ts` reads back. Without a case
    // carrying a real requester, both columns could be hardcoded to null and stay green — and a job
    // row naming nobody is a job that writes without a permission check.
    it("writes the requester who asked into the job row", async () => {
      await runner.enqueue([createInput()], {
        requester: asRequester(0, "editors"),
      });

      expect(mockPayload.jobs.queue).toHaveBeenCalledWith(
        expect.objectContaining({
          input: expect.objectContaining({ requester_id: 0, requester_collection: "editors" }),
        })
      );
    });

    // Enqueuing now joins the caller's transaction, which it did not before the scope existed. That
    // is deliberate: a job row queued by a save that then rolls back would otherwise survive it and
    // translate a document whose edit never happened. The row lives and dies with the edit.
    it("queues the job inside the caller's transaction", async () => {
      await runner.enqueue([createInput()], { transactionID: "tx-7" });

      expect(mockPayload.jobs.queue).toHaveBeenCalledWith(
        expect.objectContaining({ req: { transactionID: "tx-7" } })
      );
      expect(mockPayload.find).toHaveBeenCalledWith(
        expect.objectContaining({ req: expect.objectContaining({ transactionID: "tx-7" }) })
      );
    });

    it("passes waitUntil through to payload.jobs.queue when set (debounce)", async () => {
      const when = new Date("2024-06-01T00:00:00Z");
      await runner.enqueue([createInput({ waitUntil: when })]);

      expect(mockPayload.jobs.queue).toHaveBeenCalledWith(
        expect.objectContaining({ waitUntil: when })
      );
    });

    it("leaves waitUntil undefined for the manual path (no debounce)", async () => {
      await runner.enqueue([createInput()]);

      const arg = (mockPayload.jobs.queue as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(arg.waitUntil).toBeUndefined();
    });

    it("queues one workflow per document, not one per task", async () => {
      await runner.enqueue([
        createInput({ collectionId: "doc-1", targetLng: "de" }),
        createInput({ collectionId: "doc-1", targetLng: "fr" }),
        createInput({ collectionId: "doc-2", targetLng: "de" }),
      ]);

      expect(mockPayload.jobs.queue).toHaveBeenCalledTimes(2);
    });

    it("adds the locale to a live job instead of queuing a second one", async () => {
      const live = createLiveJob({ id: "live-job" });
      // First `find` builds the plan, the second verifies the write.
      mockPayload.find.mockResolvedValueOnce({ docs: [live] }).mockResolvedValueOnce({
        docs: [{ ...live, input: { ...live.input, target_lngs: ["de", "fr"] } }],
      });

      await runner.enqueue([createInput({ targetLng: "fr" })]);

      const write = mockPayload.db.updateOne.mock.calls[0][0];
      expect(write.collection).toBe("payload-jobs");
      expect(write.id).toBe("live-job");
      expect(write.data.input).toEqual({
        collection_slug: "posts",
        collection_id: "doc-123",
        source_lng: "en",
        strategy: "overwrite",
        publish_on_translation: false,
        target_lngs: ["de", "fr"],
      });
      expect(mockPayload.jobs.queue).not.toHaveBeenCalled();
    });

    it("does not extend a live job that belongs to a different document", async () => {
      mockPayload.find.mockResolvedValue({
        docs: [
          createJob({
            id: "other-doc-job",
            input: {
              collection_slug: "posts",
              collection_id: "doc-999",
              source_lng: "en",
              strategy: "overwrite",
              target_lngs: ["de"],
            },
          }),
        ],
      });

      await runner.enqueue([createInput({ targetLng: "fr" })]);

      expect(mockPayload.db.updateOne).not.toHaveBeenCalled();
      expect(mockPayload.jobs.queue).toHaveBeenCalledTimes(1);
    });

    it("never cancels or deletes a job when enqueuing", async () => {
      const live = createLiveJob({
        id: "live-job",
      });
      mockPayload.find.mockResolvedValueOnce({ docs: [live] }).mockResolvedValueOnce({
        docs: [{ ...live, input: { ...live.input, target_lngs: ["de", "fr"] } }],
      });

      await runner.enqueue([createInput({ targetLng: "fr" })]);

      expect(mockPayload.jobs.cancel).not.toHaveBeenCalled();
      expect(mockPayload.delete).not.toHaveBeenCalled();
    });

    it("gives the locale its own job when the live one finished after the write landed", async () => {
      const live = createLiveJob({ id: "live-job" });
      mockPayload.find.mockResolvedValueOnce({ docs: [live] }).mockResolvedValueOnce({
        docs: [
          {
            ...live,
            completedAt: "2026-01-01T00:00:01Z",
            input: { ...live.input, target_lngs: ["de", "fr"] },
          },
        ],
      });

      await runner.enqueue([createInput({ targetLng: "fr" })]);

      expect(mockPayload.jobs.queue).toHaveBeenCalledTimes(1);
      expect(mockPayload.jobs.queue).toHaveBeenCalledWith(
        expect.objectContaining({
          input: expect.objectContaining({ target_lngs: ["fr"] }),
        })
      );
    });

    it("retries the write once when a concurrent append replaced the list", async () => {
      const live = createLiveJob({ id: "live-job" });
      const clobbered = { ...live, input: { ...live.input, target_lngs: ["de", "es"] } };
      mockPayload.find
        .mockResolvedValueOnce({ docs: [live] })
        .mockResolvedValueOnce({ docs: [clobbered] })
        .mockResolvedValueOnce({
          docs: [{ ...live, input: { ...live.input, target_lngs: ["de", "es", "fr"] } }],
        });

      await runner.enqueue([createInput({ targetLng: "fr" })]);

      expect(mockPayload.db.updateOne).toHaveBeenCalledTimes(2);
      expect(mockPayload.jobs.queue).not.toHaveBeenCalled();
    });

    it("gives the locale its own job when even the retry does not land it", async () => {
      const live = createLiveJob({ id: "live-job" });
      const withoutIt = { ...live, input: { ...live.input, target_lngs: ["de", "es"] } };
      mockPayload.find
        .mockResolvedValueOnce({ docs: [live] })
        .mockResolvedValueOnce({ docs: [withoutIt] })
        .mockResolvedValueOnce({ docs: [withoutIt] });

      await runner.enqueue([createInput({ targetLng: "fr" })]);

      expect(mockPayload.jobs.queue).toHaveBeenCalledWith(
        expect.objectContaining({
          input: expect.objectContaining({ target_lngs: ["fr"] }),
        })
      );
    });

    it("pushes a not-yet-started job's debounce out to this request's", async () => {
      const live = createLiveJob({ id: "live-job" });
      mockPayload.find.mockResolvedValue({ docs: [live] });
      const waitUntil = new Date("2026-02-02T00:00:00.000Z");

      await runner.enqueue([createInput({ targetLng: "de", waitUntil })]);

      expect(mockPayload.db.updateOne.mock.calls[0][0].data).toMatchObject({
        waitUntil: "2026-02-02T00:00:00.000Z",
      });
    });

    it("leaves a running job's schedule alone", async () => {
      const running = createLiveJob({ id: "live-job", processing: true });
      mockPayload.find.mockResolvedValue({ docs: [running] });

      await runner.enqueue([
        createInput({ targetLng: "de", waitUntil: new Date("2026-02-02T00:00:00.000Z") }),
      ]);

      expect(mockPayload.db.updateOne).not.toHaveBeenCalled();
    });

    it("queues alongside a running job when the host enabled concurrency control", async () => {
      mockPayload.config.jobs = { enableConcurrencyControl: true };
      mockPayload.find.mockResolvedValue({
        docs: [
          createLiveJob({
            id: "running-job",
            processing: true,
          }),
        ],
      });

      await runner.enqueue([createInput({ targetLng: "fr" })]);

      expect(mockPayload.db.updateOne).not.toHaveBeenCalled();
      expect(mockPayload.jobs.queue).toHaveBeenCalledTimes(1);
    });

    it("reads the job table once for the whole batch, however many documents it spans", async () => {
      await runner.enqueue([
        createInput({ collectionSlug: "posts" as CollectionSlug, collectionId: "post-1" }),
        createInput({ collectionSlug: "posts" as CollectionSlug, collectionId: "post-2" }),
        createInput({ collectionSlug: "pages" as CollectionSlug, collectionId: "page-1" }),
      ]);

      expect(mockPayload.find).toHaveBeenCalledTimes(1);
      expect(mockPayload.jobs.queue).toHaveBeenCalledTimes(3);
    });

    it("stores the reference as flat text, coercing the id to a string", async () => {
      // The job input stores a flat text reference (ID-agnostic) instead of a
      // Payload relationship field. The relationship field validated the value
      // type against the collection's ID type, so a string id for a number-id
      // collection silently failed validation and left the job stuck. Text
      // storage sidesteps that; the id is normalized to a string on write.
      // See docs/DEPRECATIONS.md#jobs-input-collection-field

      // A number id (e.g. from a number-id collection) is stored as a string
      await runner.enqueue([createInput({ collectionId: 5 as unknown as string })]);
      expect(mockPayload.jobs.queue).toHaveBeenCalledWith(
        expect.objectContaining({
          input: expect.objectContaining({
            collection_slug: "posts",
            collection_id: "5",
          }),
        })
      );
      mockPayload.jobs.queue.mockClear();

      // A string id (uuid/text collection) round-trips unchanged
      await runner.enqueue([createInput({ collectionId: "uuid-abc" })]);
      expect(mockPayload.jobs.queue).toHaveBeenCalledWith(
        expect.objectContaining({
          input: expect.objectContaining({
            collection_slug: "posts",
            collection_id: "uuid-abc",
          }),
        })
      );

      // The legacy relationship field is no longer written
      const lastCall = mockPayload.jobs.queue.mock.calls.at(-1)?.[0];
      expect(lastCall?.input).not.toHaveProperty("collection");
    });
  });

  describe("cancel", () => {
    const OWN_JOBS = {
      or: [
        { workflowSlug: { equals: "translate_document_locales" } },
        { taskSlug: { equals: "translate_document" } },
      ],
    };

    it("cancels and deletes the plugin's own jobs among the ids it is handed", async () => {
      mockPayload.find.mockResolvedValue({
        docs: [createJob({ id: "job-1" }), createJob({ id: "job-2" })],
      });

      await runner.cancel(["job-1", "job-2"]);

      expect(mockPayload.find.mock.calls[0][0].where).toEqual({
        and: [OWN_JOBS, { id: { in: ["job-1", "job-2"] } }],
      });
      expect(mockPayload.jobs.cancel).toHaveBeenCalledWith({
        where: { and: [OWN_JOBS, { id: { in: ["job-1", "job-2"] } }] },
        queue: "translations",
      });
      expect(mockPayload.delete).toHaveBeenCalledWith(
        expect.objectContaining({ collection: "payload-jobs", id: "job-1" })
      );
      expect(mockPayload.delete).toHaveBeenCalledWith(
        expect.objectContaining({ collection: "payload-jobs", id: "job-2" })
      );
    });

    it("touches nothing when none of the ids is one of the plugin's jobs", async () => {
      mockPayload.find.mockResolvedValue({ docs: [] });

      await runner.cancel(["someone-elses-job"]);

      expect(mockPayload.jobs.cancel).not.toHaveBeenCalled();
      expect(mockPayload.delete).not.toHaveBeenCalled();
    });

    it("does nothing for empty array", async () => {
      await runner.cancel([]);

      expect(mockPayload.jobs.cancel).not.toHaveBeenCalled();
      expect(mockPayload.delete).not.toHaveBeenCalled();
    });
  });

  describe("run", () => {
    afterEach(() => {
      expect(mockPayload.jobs.runByID).not.toHaveBeenCalled();
    });

    it("returns not_found when task does not exist", async () => {
      mockPayload.find.mockResolvedValue({ docs: [] });

      const result = await runner.run("nonexistent");

      expect(result).toEqual({ success: false, error: "not_found" });
    });

    it("returns already_completed when task is completed", async () => {
      const completedJob = createJob({ completedAt: "2024-01-01T01:00:00Z" });
      mockPayload.find.mockResolvedValue({ docs: [completedJob] });

      const result = await runner.run("job-123");

      expect(result).toEqual({ success: false, error: "already_completed" });
    });

    it("retries a workflow whose locales are logged but whose run failed", async () => {
      const partiallyFailed = createJob({
        input: {
          collection_slug: "posts",
          collection_id: "doc-123",
          source_lng: "en",
          target_lngs: ["de", "fr"],
          strategy: "overwrite",
        },
        log: [
          { state: "succeeded", completedAt: "2024-01-01T00:01:00Z", input: { target_lng: "de" } },
          { state: "failed", completedAt: "2024-01-01T00:02:00Z", input: { target_lng: "fr" } },
        ],
      });
      mockPayload.find.mockResolvedValue({ docs: [partiallyFailed] });

      const result = await runner.run("job-123");

      expect(result).toEqual({ success: true });
      expect(mockPayload.jobs.run).toHaveBeenCalledWith({
        queue: "translations",
        where: { id: { equals: "job-123" } },
        limit: 1,
      });
    });

    it("reports failure when the picker took nothing", async () => {
      mockPayload.find.mockResolvedValue({ docs: [createJob()] });
      mockPayload.jobs.run.mockResolvedValue({ jobStatus: {}, remainingJobsFromQueried: 0 });

      expect(await runner.run("job-123")).toEqual({
        success: false,
        error: "already_running",
      });
    });

    it("clears the blockers even for a job that is neither running nor failed", async () => {
      const stillDebounced = new Date(Date.now() + 60_000).toISOString();
      const queued = createJob({ processing: false, waitUntil: stillDebounced });
      mockPayload.find.mockResolvedValue({ docs: [queued] });

      const result = await runner.run("job-123");

      expect(mockPayload.update).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "job-123",
          data: { processing: false, waitUntil: null },
        })
      );
      expect(result).toEqual({ success: true });
    });

    it("returns already_running when a job is genuinely in flight (fresh lock)", async () => {
      const runningJob = createJob({
        processing: true,
        updatedAt: new Date().toISOString(),
      });
      mockPayload.find.mockResolvedValue({ docs: [runningJob] });

      const result = await runner.run("job-123");

      expect(result).toEqual({ success: false, error: "already_running" });
      expect(mockPayload.jobs.run).not.toHaveBeenCalled();
      // Clearing above this guard would reset `processing` on a live job and let a second worker
      // take the same document.
      expect(mockPayload.update).not.toHaveBeenCalled();
    });

    it("re-runs a job whose processing lock is stale (killed mid-run)", async () => {
      // processing=true but updatedAt far older than staleJobTimeoutMs — the
      // owning run is presumed dead, so force-run clears the lock and re-runs
      // it instead of refusing it as already-running.
      const staleJob = createJob({
        processing: true,
        updatedAt: "2024-01-01T00:00:00Z",
      });
      mockPayload.find.mockResolvedValue({ docs: [staleJob] });

      const result = await runner.run("job-123");

      expect(result).toEqual({ success: true });
      // stale lock cleared first so the queue picker can select it
      expect(mockPayload.update).toHaveBeenCalledWith(
        expect.objectContaining({
          collection: "payload-jobs",
          id: "job-123",
          data: { processing: false, waitUntil: null },
        })
      );
      expect(mockPayload.jobs.run).toHaveBeenCalledWith({
        queue: "translations",
        where: { id: { equals: "job-123" } },
        limit: 1,
      });
      // update (lock reset) must precede jobs.run — a regression that runs first
      // would leave the job stuck processing: true when run rejects
      expect(mockPayload.update.mock.invocationCallOrder[0]).toBeLessThan(
        mockPayload.jobs.run.mock.invocationCallOrder[0]
      );
    });

    it("re-runs a stale locked job and propagates jobs.run rejection after resetting the lock", async () => {
      const staleJob = createJob({
        processing: true,
        updatedAt: "2024-01-01T00:00:00Z",
      });
      mockPayload.find.mockResolvedValue({ docs: [staleJob] });
      mockPayload.update.mockResolvedValue({ docs: [staleJob] });
      mockPayload.jobs.run.mockRejectedValueOnce(new Error("boom"));

      await expect(runner.run("job-123")).rejects.toThrow("boom");
      // lock reset must have been called even though jobs.run threw
      expect(mockPayload.update).toHaveBeenCalledWith(
        expect.objectContaining({
          collection: "payload-jobs",
          id: "job-123",
          data: { processing: false, waitUntil: null },
        })
      );
    });

    it("does not revive a job that has given up, so its retries are not spent again", async () => {
      mockPayload.find.mockResolvedValue({ docs: [createJob({ hasError: true })] });

      const result = await runner.run("job-123");

      expect(result).toEqual({ success: false, error: "already_completed" });
      expect(mockPayload.update).not.toHaveBeenCalled();
      expect(mockPayload.jobs.run).not.toHaveBeenCalled();
    });

    it("runs a pending task via the where-based picker (not runByID)", async () => {
      const pendingJob = createJob();
      mockPayload.find.mockResolvedValue({ docs: [pendingJob] });

      const result = await runner.run("job-123");

      expect(result).toEqual({ success: true });
      expect(mockPayload.jobs.run).toHaveBeenCalledWith({
        queue: "translations",
        where: { id: { equals: "job-123" } },
        limit: 1,
      });
      expect(mockPayload.update.mock.invocationCallOrder[0]).toBeLessThan(
        mockPayload.jobs.run.mock.invocationCallOrder[0]
      );
      expect(mockPayload.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            and: [
              {
                or: [
                  { workflowSlug: { equals: "translate_document_locales" } },
                  { taskSlug: { equals: "translate_document" } },
                ],
              },
              { id: { equals: "job-123" } },
            ],
          },
        })
      );
    });

    it("awaits the job execution before resolving", async () => {
      // The run must complete within the request (so nothing is abandoned after
      // the HTTP response). A rejection from jobs.run must propagate, not be
      // swallowed as a false success.
      const pendingJob = createJob();
      mockPayload.find.mockResolvedValue({ docs: [pendingJob] });
      mockPayload.jobs.run.mockRejectedValueOnce(new Error("boom"));

      await expect(runner.run("job-123")).rejects.toThrow("boom");
    });

    it("treats a running job with a missing/invalid updatedAt as stale and re-runs it", async () => {
      // isStale returns true for NaN updatedAt — the job must be re-run rather
      // than permanently refused as already-running.
      const badJob = createJob({ processing: true, updatedAt: "" });
      mockPayload.find.mockResolvedValue({ docs: [badJob] });

      const result = await runner.run("job-123");

      expect(result).toEqual({ success: true });
      expect(mockPayload.jobs.run).toHaveBeenCalled();
    });
  });

  describe("reclaimStaleJobs", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it("releases only the plugin's own stale jobs, found by real payload-jobs columns", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
      mockPayload.find.mockResolvedValue({
        docs: [createJob({ id: "a" }), createJob({ id: "b" })],
      });

      const count = await runner.reclaimStaleJobs();

      expect(count).toBe(2);
      // Narrows by real payload-jobs columns only (no JSON-path traversal,
      // which would hit the drizzle SQLite issue documented in findByCollection).
      const expectedCutoff = new Date(
        Date.parse("2026-01-01T00:00:00.000Z") - 300_000
      ).toISOString();
      expect(mockPayload.find.mock.calls[0][0].where).toEqual({
        and: [
          {
            or: [
              { workflowSlug: { equals: "translate_document_locales" } },
              { taskSlug: { equals: "translate_document" } },
            ],
          },
          {
            and: [
              { processing: { equals: true } },
              { completedAt: { exists: false } },
              { updatedAt: { less_than: expectedCutoff } },
            ],
          },
        ],
      });
      for (const id of ["a", "b"]) {
        expect(mockPayload.update).toHaveBeenCalledWith(
          expect.objectContaining({ collection: "payload-jobs", id, data: { processing: false } })
        );
      }
    });

    it("returns 0 when nothing is stale", async () => {
      mockPayload.find.mockResolvedValue({ docs: [] });
      expect(await runner.reclaimStaleJobs()).toBe(0);
      expect(mockPayload.update).not.toHaveBeenCalled();
    });
  });

  describe("findByCollection", () => {
    it("finds tasks by collection slug", async () => {
      // Mock returns only jobs matching the collection (simulating DB where clause)
      const jobs = [
        createJob({
          id: "job-1",
          input: { collection: { relationTo: "posts", value: "doc-1" } },
        }),
        createJob({
          id: "job-2",
          input: { collection: { relationTo: "posts", value: "doc-2" } },
        }),
      ];
      mockPayload.find.mockResolvedValue({ docs: jobs });

      const tasks = await runner.findByCollection("posts");

      expect(tasks).toHaveLength(2);
      expect(tasks[0].id).toBe("job-1");
      expect(tasks[1].id).toBe("job-2");
    });

    it("filters by document ids when provided", async () => {
      // Mock returns only jobs matching collection and document ids (simulating DB where clause)
      const jobs = [
        createJob({
          id: "job-1",
          input: { collection: { relationTo: "posts", value: "doc-1" } },
        }),
        createJob({
          id: "job-2",
          input: { collection: { relationTo: "posts", value: "doc-2" } },
        }),
      ];
      mockPayload.find.mockResolvedValue({ docs: jobs });

      const tasks = await runner.findByCollection("posts" as CollectionSlug, ["doc-1", "doc-2"]);

      expect(tasks).toHaveLength(2);
      expect(tasks[0].id).toBe("job-1");
      expect(tasks[1].id).toBe("job-2");
    });

    it("returns normalized tasks", async () => {
      const job = createJob({
        id: "job-123",
        completedAt: "2024-01-01T01:00:00Z",
      });
      mockPayload.find.mockResolvedValue({ docs: [job] });

      const tasks = await runner.findByCollection("posts" as CollectionSlug);

      expect(tasks[0]).toMatchObject({
        id: "job-123",
        status: "completed",
        input: {
          collectionSlug: "posts",
          collectionId: "doc-123",
        },
      });
    });

    it("asks the database for the collection and the documents, in both stored shapes", async () => {
      await runner.findByCollection("posts" as CollectionSlug, [5, 6]);

      const whereArg = mockPayload.find.mock.calls[0][0].where;
      expect(whereArg).toEqual({
        and: [
          {
            or: [
              { workflowSlug: { equals: "translate_document_locales" } },
              { taskSlug: { equals: "translate_document" } },
            ],
          },
          {
            and: [
              {
                or: [
                  { "input.collection_slug": { equals: "posts" } },
                  { "input.collection.relationTo": { equals: "posts" } },
                ],
              },
              {
                or: [
                  { "input.collection_id": { in: ["5", 5, "6", 6] } },
                  { "input.collection.value": { in: ["5", 5, "6", 6] } },
                ],
              },
            ],
          },
        ],
      });
    });

    it("offers a document id in both forms the store may hold", async () => {
      await runner.findByCollection("posts" as CollectionSlug, [5, 6]);

      const whereArg = mockPayload.find.mock.calls[0][0].where;
      expect(
        JSON.stringify(whereArg),
        "the legacy relationship stored a numeric collection's id as a number, and a number never equals a string"
      ).toContain('"in":["5",5,"6",6]');
    });

    it("keeps its own-jobs condition when it narrows, rather than replacing it", async () => {
      await runner.findByCollection("posts" as CollectionSlug);

      const whereArg = mockPayload.find.mock.calls[0][0].where;
      expect(
        whereArg.and[0],
        "a workflow row carries no taskSlug, so dropping this or returns nothing"
      ).toEqual({
        or: [
          { workflowSlug: { equals: "translate_document_locales" } },
          { taskSlug: { equals: "translate_document" } },
        ],
      });
    });

    it("adds completedAt to the where clause when asked to exclude finished jobs", async () => {
      await runner.findByCollection("posts" as CollectionSlug, { excludeCompleted: true });

      const whereArg = mockPayload.find.mock.calls[0][0].where;
      expect(whereArg.and[1].and).toContainEqual({ completedAt: { exists: false } });
      expect(
        JSON.stringify(whereArg),
        "nothing asked about a document, so nothing narrows by one"
      ).not.toContain("collection_id");
    });

    it("reads the deprecated array form as documentIds", async () => {
      const jobs = [
        createJob({ id: "job-1", input: { collection_slug: "posts", collection_id: "doc-1" } }),
        createJob({ id: "job-2", input: { collection_slug: "posts", collection_id: "doc-2" } }),
      ];
      mockPayload.find.mockResolvedValue({ docs: jobs });

      const positional = await runner.findByCollection("posts" as CollectionSlug, ["doc-1"]);
      const object = await runner.findByCollection("posts" as CollectionSlug, {
        documentIds: ["doc-1"],
      });

      expect(positional.map((t) => t.id)).toEqual(["job-1"]);
      expect(object.map((t) => t.id)).toEqual(positional.map((t) => t.id));
    });

    it("matches jobs stored in both the legacy and the new shape", async () => {
      // payload.find returns the full per-task set; the runner narrows it
      // client-side by slug + id. The result must span both stored shapes:
      // legacy `collection: { relationTo, value }` (value possibly a number)
      // and the new flat `collection_slug` / `collection_id` text fields.
      const legacyJob = createJob({
        id: "legacy-job",
        input: {
          collection: { relationTo: "posts" as CollectionSlug, value: 5 },
        },
      });
      const newJob = createJob({
        id: "new-job",
        input: { collection_slug: "posts", collection_id: "7" },
      });
      const unrelatedJob = createJob({
        id: "unrelated",
        input: { collection_slug: "posts", collection_id: "99" },
      });
      mockPayload.find.mockResolvedValue({
        docs: [legacyJob, newJob, unrelatedJob],
      });

      const tasks = await runner.findByCollection("posts" as CollectionSlug, [5, "7"]);

      expect(tasks.map((t) => t.id).sort()).toEqual(["legacy-job", "new-job"]);
    });

    it("returns every task in the collection when documentIds is omitted", async () => {
      const jobs = [
        createJob({
          id: "a",
          input: { collection: { relationTo: "posts", value: "1" } },
        }),
        createJob({
          id: "b",
          input: { collection: { relationTo: "posts", value: "2" } },
        }),
      ];
      mockPayload.find.mockResolvedValue({ docs: jobs });

      const tasks = await runner.findByCollection("posts" as CollectionSlug);

      expect(tasks.map((t) => t.id)).toEqual(["a", "b"]);
    });
  });
});
