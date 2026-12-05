import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Payload, PayloadRequest, CollectionSlug } from "payload";

import { EnqueueTranslationHandler } from "../handler.js";
import type { TaskRunner, TaskRunnerFactory } from "../../../modules/task-runner/index.js";
import { storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import { DEFAULT_MAX_DOCUMENTS_PER_REQUEST } from "../../../../settings.js";

vi.mock("../../_lib/collection-utils.js", () => ({
  isCollectionAvailable: vi.fn((slug: string, available: Set<string>) =>
    available.has(slug) ? slug : null
  ),
}));

const request = (body: unknown): PayloadRequest =>
  ({
    payload: {
      collections: { posts: { config: { versions: { drafts: true } } } },
      config: { localization: { defaultLocale: "en", locales: ["en", "de", "fr"] } },
      logger: { warn: vi.fn() },
    } as unknown as Payload,
    json: vi.fn().mockResolvedValue(body),
  }) as unknown as PayloadRequest;

const ask = { target_lng: "de", collection_slug: "posts", collection_id: ["doc-1"] };

describe("enqueue translates from the original", () => {
  let runner: TaskRunner;
  let handler: EnqueueTranslationHandler;

  beforeEach(() => {
    runner = { enqueue: vi.fn().mockResolvedValue(undefined), stop: vi.fn(), run: vi.fn() };
    const factory: TaskRunnerFactory = {
      create: vi.fn().mockReturnValue(runner),
      capabilities: { stop: true, run: true },
      report: vi.fn(),
    };
    handler = new EnqueueTranslationHandler(
      {
        availableCollections: new Set(["posts"] as CollectionSlug[]),
        maxDocumentsPerRequest: DEFAULT_MAX_DOCUMENTS_PER_REQUEST,
        canHoldText: () => true,
        holdsText: () => true,
        access: {
          translate: () => true,
          translateInBulk: () => true,
          publish: () => true,
          manageJobs: () => true,
        },
      },
      factory,
      () => storeDouble()
    );
  });

  const enqueuedSources = () =>
    vi.mocked(runner.enqueue).mock.calls[0]?.[0].map((task) => task.sourceLng);

  it("takes the original when the request names no source", async () => {
    const response = await handler.handleDocument(request(ask));

    expect(response.status).toBe(200);
    expect(enqueuedSources()).toEqual(["en"]);
  });

  it("refuses a request that names the original as its source, saying the field was removed", async () => {
    const response = await handler.handleDocument(request({ ...ask, source_lng: "en" }));

    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).toContain("`source_lng` was removed");
    expect(runner.enqueue).not.toHaveBeenCalled();
  });

  it("refuses a request that names another locale as its source, and enqueues nothing", async () => {
    const response = await handler.handleDocument(request({ ...ask, source_lng: "fr" }));

    expect(response.status).toBe(400);
    expect(runner.enqueue).not.toHaveBeenCalled();
  });

  it("refuses a list request that names a source", async () => {
    const response = await handler.handleList(
      request({ ...ask, source_lng: "en", target_lng: "fr" })
    );

    expect(response.status).toBe(400);
    expect(runner.enqueue).not.toHaveBeenCalled();
  });
});
