import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Payload, PayloadRequest, CollectionSlug } from "payload";

import type { TaskRunnerFactory, TaskRunner } from "../../../modules/task-runner/index.js";
import { storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";

vi.mock("../../_lib/collection-utils.js", () => ({
  isCollectionAvailable: vi.fn((slug: string, available: Set<string>) =>
    available.has(slug) ? slug : null
  ),
}));

vi.mock("../../../shared/access/refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

vi.mock("../../../shared/payload/collections.js", () => ({
  getAllCollectionIds: vi.fn(),
}));

const { EnqueueTranslationHandler } = await import("../handler.js");
const { getAllCollectionIds } = await import("../../../shared/payload/collections.js");

const CEILING = 3;
const ANNA = { id: "anna", collection: "users", _strategy: "local-jwt" };

const granting = {
  translate: () => true,
  translateInBulk: () => true,
  publish: () => true,
  manageJobs: () => true,
};

const documents = (count: number): string[] =>
  Array.from({ length: count }, (_, index) => `doc-${index}`);

const asking = (collection_id: string[], select_all = false) => {
  return {
    target_lng: ["de"],
    collection_slug: "posts",
    collection_id,
    ...(select_all ? { select_all: true } : {}),
  };
};

describe("one request may not queue more documents than the host allows", () => {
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

  const handlerAllowing = (maxDocumentsPerRequest: number) =>
    new EnqueueTranslationHandler(
      {
        availableCollections: new Set(["posts"] as CollectionSlug[]),
        canHoldText: () => true,
        holdsText: () => true,
        access: granting,
        maxDocumentsPerRequest,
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

  it("refuses a list one document over the ceiling, and queues none of it", async () => {
    const response = await handlerAllowing(CEILING).handleList(
      request(asking(documents(CEILING + 1)))
    );

    expect(response.status).toBe(400);
    expect(
      await response.text(),
      "the caller is told how many they asked for and how many they may ask for"
    ).toMatch(/4[\s\S]*3/u);
    expect(runner.enqueue).not.toHaveBeenCalled();
  });

  it("queues a list that reaches the ceiling exactly", async () => {
    await handlerAllowing(CEILING).handleList(request(asking(documents(CEILING))));

    expect(runner.enqueue).toHaveBeenCalled();
  });

  it("refuses a whole collection larger than the ceiling", async () => {
    (getAllCollectionIds as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      ids: documents(CEILING + 1),
      total: CEILING + 40,
    });

    const response = await handlerAllowing(CEILING).handleList(request(asking(["ignored"], true)));

    expect(
      response.status,
      "select-all is the unbounded case; a ceiling that does not reach it bounds nothing"
    ).toBe(400);
    expect(runner.enqueue).not.toHaveBeenCalled();
  });

  it("names the number the collection holds, not the number it read", async () => {
    (getAllCollectionIds as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      ids: documents(CEILING + 1),
      total: CEILING + 40,
    });

    const response = await handlerAllowing(CEILING).handleList(request(asking(["ignored"], true)));

    expect(await response.text()).toContain(String(CEILING + 40));
  });

  it("reads one document past the ceiling and no further", async () => {
    (getAllCollectionIds as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      ids: documents(CEILING + 1),
      total: CEILING + 40,
    });

    await handlerAllowing(CEILING).handleList(request(asking(["ignored"], true)));

    expect(
      getAllCollectionIds,
      "a refusal must not cost a read of the whole collection"
    ).toHaveBeenCalledWith(expect.anything(), expect.anything(), expect.anything(), CEILING + 1);
  });

  it("takes the ceiling from the host rather than a constant of its own", async () => {
    await handlerAllowing(CEILING + 1).handleList(request(asking(documents(CEILING + 1))));

    expect(runner.enqueue).toHaveBeenCalled();
  });
});
