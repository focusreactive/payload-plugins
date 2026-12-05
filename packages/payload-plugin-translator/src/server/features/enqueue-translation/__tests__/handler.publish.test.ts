import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Payload, PayloadRequest, CollectionSlug } from "payload";

import type { TaskRunnerFactory, TaskRunner } from "../../../modules/task-runner/index.js";
import type { TranslatorAccess } from "../../../shared/access/index.js";
import { storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import { DEFAULT_MAX_DOCUMENTS_PER_REQUEST } from "../../../../settings.js";

vi.mock("../../_lib/collection-utils.js", () => ({
  isCollectionAvailable: vi.fn((slug: string, available: Set<string>) =>
    available.has(slug) ? slug : null
  ),
}));

vi.mock("../../../shared/access/refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

const { EnqueueTranslationHandler } = await import("../handler.js");

const ANNA = { id: "anna", collection: "users", _strategy: "local-jwt" };

const granting = (publish: boolean): TranslatorAccess => {
  return {
    translate: vi.fn().mockResolvedValue(true),
    translateInBulk: vi.fn().mockResolvedValue(true),
    publish: vi.fn().mockResolvedValue(publish),
    manageJobs: vi.fn().mockResolvedValue(true),
  };
};

describe("the right to publish is asked for by the request, not by the route", () => {
  let runner: TaskRunner;
  let factory: TaskRunnerFactory;

  const request = (body: unknown): PayloadRequest =>
    ({
      payload: {
        collections: {},
        config: { localization: { defaultLocale: "en", locales: ["en", "de"] } },
        logger: { warn: vi.fn() },
      } as unknown as Payload,
      user: ANNA,
      json: vi.fn().mockResolvedValue(body),
    }) as unknown as PayloadRequest;

  const oneDocument = {
    target_lng: ["de"],
    collection_slug: "posts",
    collection_id: ["mine"],
  };

  const handlerWith = (access: TranslatorAccess) =>
    new EnqueueTranslationHandler(
      {
        availableCollections: new Set(["posts"] as CollectionSlug[]),
        maxDocumentsPerRequest: DEFAULT_MAX_DOCUMENTS_PER_REQUEST,
        canHoldText: () => true,
        holdsText: () => true,
        access,
      },
      factory,
      () => storeDouble()
    );

  beforeEach(() => {
    vi.clearAllMocks();
    runner = { enqueue: vi.fn().mockResolvedValue(undefined), stop: vi.fn(), run: vi.fn() };
    factory = {
      create: vi.fn().mockReturnValue(runner),
      capabilities: { stop: true, run: true },
      report: vi.fn(),
    };
  });

  it("asks when the request asked to publish", async () => {
    const access = granting(true);

    await handlerWith(access).handleDocument(
      request({ ...oneDocument, publish_on_translation: true })
    );

    expect(access.publish).toHaveBeenCalled();
    expect(runner.enqueue).toHaveBeenCalled();
  });

  it("never asks when the request did not", async () => {
    const access = granting(false);

    await handlerWith(access).handleDocument(request(oneDocument));

    expect(
      access.publish,
      "an editor who may not publish must still be able to ask for a translation"
    ).not.toHaveBeenCalled();
    expect(runner.enqueue).toHaveBeenCalled();
  });

  it("queues nothing when the right is refused", async () => {
    const access = granting(false);

    const response = await handlerWith(access).handleDocument(
      request({ ...oneDocument, publish_on_translation: true })
    );

    expect(response.status).toBe(403);
    expect(runner.enqueue).not.toHaveBeenCalled();
  });
});
