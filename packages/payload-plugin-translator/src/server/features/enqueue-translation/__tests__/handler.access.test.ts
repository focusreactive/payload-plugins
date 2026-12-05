import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Payload, PayloadRequest, CollectionSlug } from "payload";

import type { TaskRunnerFactory, TaskRunner } from "../../../modules/task-runner/index.js";
import { storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import { DEFAULT_MAX_DOCUMENTS_PER_REQUEST } from "../../../../settings.js";

vi.mock("../../_lib/collection-utils.js", () => ({
  isCollectionAvailable: vi.fn((slug: string, available: Set<string>) =>
    available.has(slug) ? slug : null
  ),
}));

vi.mock("../../../shared/payload/collections.js", () => ({
  getAllCollectionIds: vi.fn().mockResolvedValue({ ids: ["mine"], total: 1 }),
}));

vi.mock("../../../shared/access/refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

const { EnqueueTranslationHandler } = await import("../handler.js");
const { refusedTargets } = await import("../../../shared/access/refusedTargets.js");

const refusing = (...ids: string[]) =>
  (refusedTargets as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(new Set(ids));

const ANNA = { id: "anna", collection: "users" };

describe("enqueue asks about every document it was named", () => {
  let runner: TaskRunner;
  let factory: TaskRunnerFactory;
  let handler: InstanceType<typeof EnqueueTranslationHandler>;

  const request = (body: unknown): PayloadRequest =>
    ({
      payload: {
        collections: {},
        config: { localization: { defaultLocale: "en", locales: ["en", "de", "fr"] } },
        logger: { warn: vi.fn() },
      } as unknown as Payload,
      user: ANNA,
      json: vi.fn().mockResolvedValue(body),
    }) as unknown as PayloadRequest;

  const twoDocuments = {
    target_lng: ["de"],
    collection_slug: "posts",
    collection_id: ["mine", "theirs"],
  };

  const twoDocumentsTwoLocales = { ...twoDocuments, target_lng: ["de", "fr"] };

  const queuedIds = () =>
    ((runner.enqueue as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] ?? []).map(
      (task: { collectionId: string }) => task.collectionId
    );

  beforeEach(() => {
    vi.clearAllMocks();
    (refusedTargets as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(new Set<string>());
    runner = {
      enqueue: vi.fn().mockResolvedValue(undefined),
      stop: vi.fn(),
      run: vi.fn(),
    };
    factory = {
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

  it("does not queue a document the update rule refuses", async () => {
    refusing("theirs");

    await handler.handleList(request(twoDocuments));

    expect(queuedIds()).not.toContain("theirs");
  });

  it("still queues the documents in the same request that it allows", async () => {
    refusing("theirs");

    await handler.handleList(request(twoDocuments));

    expect(queuedIds()).toEqual(["mine"]);
  });

  it("names the refused documents in the answer", async () => {
    refusing("theirs");

    const body = await (await handler.handleList(request(twoDocuments))).json();

    expect(body).toMatchObject({ data: { refused: ["theirs"], queued: 1 } });
  });

  it("names a refused document once however many locales asked for it", async () => {
    refusing("theirs");

    const body = await (await handler.handleList(request(twoDocumentsTwoLocales))).json();

    expect(body.data.refused).toEqual(["theirs"]);
  });

  it("counts the queued tasks, not the queued documents", async () => {
    refusing("theirs");

    const body = await (await handler.handleList(request(twoDocumentsTwoLocales))).json();

    expect(body.data.queued).toBe(2);
  });

  it("asks about the ids the caller named, for this collection and this user", async () => {
    await handler.handleList(request(twoDocuments));

    expect(refusedTargets).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "posts", ids: ["mine", "theirs"], user: ANNA })
    );
  });

  it("asks nothing per document when the caller said select_all", async () => {
    await handler.handleList(request({ ...twoDocuments, select_all: true }));

    expect(refusedTargets).not.toHaveBeenCalled();
  });

  it("says nothing about refusals when there were none", async () => {
    const body = await (await handler.handleList(request(twoDocuments))).json();

    expect(body.data).not.toHaveProperty("refused");
  });
});

describe("a document the caller may not read, where the write is live", () => {
  const requestHolding = (holding: readonly string[], body: unknown): PayloadRequest =>
    ({
      payload: {
        collections: {},
        config: { localization: { defaultLocale: "en", locales: ["en", "de", "fr"] } },
        logger: { warn: vi.fn() },
        find: vi.fn(async ({ locale }: { locale: string }) => ({
          docs: holding.includes(locale) ? [{ id: "mine" }] : [],
        })),
      } as unknown as Payload,
      user: ANNA,
      json: vi.fn().mockResolvedValue(body),
    }) as unknown as PayloadRequest;

  it("is reported as refused, not as a locale holding nothing", async () => {
    (refusedTargets as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(new Set(["theirs"]));
    const runner = {
      enqueue: vi.fn().mockResolvedValue(undefined),
      stop: vi.fn(),
      run: vi.fn(),
    } as unknown as TaskRunner;
    const handler = new EnqueueTranslationHandler(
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
      {
        create: vi.fn().mockReturnValue(runner),
        capabilities: { stop: true, run: true },
        report: vi.fn(),
      } as unknown as TaskRunnerFactory,
      () => storeDouble()
    );

    const response = await handler.handleDocument(
      requestHolding([], {
        target_lng: ["de"],
        collection_slug: "posts",
        collection_id: ["theirs"],
        filters: [{ kind: "leaves", addresses: ["title"] }],
      })
    );

    expect(response.status).toBe(200);
    expect((await response.json()).data.refused).toEqual(["theirs"]);
    expect(runner.enqueue, "nothing was authorised, so nothing is queued").toHaveBeenCalledWith(
      [],
      expect.anything()
    );
  });
});
