import { describe, it, expect, vi } from "vitest";
import type { CollectionSlug, Field, Payload, PayloadRequest } from "payload";

import { resolveSettings } from "../../../settings.js";
import type { ProvenanceReceipt, ProvenanceStore } from "../../../core/domain/provenance/index.js";
import { ProvenanceService, provenanceIo } from "../../modules/provenance/index.js";
import type { Task, TaskFilter, TaskRunner } from "../../modules/task-runner/index.js";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap.js";

import { createTranslationRoutes } from "../createTranslationRoutes.js";

const PAGES = "pages" as CollectionSlug;
const schema: Field[] = [{ name: "title", type: "text", localized: true }];
const STORED_DOCUMENTS = ["visible", "hidden"];
const UNREADABLE = "hidden";
const DELETED = "deleted";

type ReadArgs = {
  id?: string;
  where?: { id: { in: string[] } };
  overrideAccess?: boolean;
  user?: unknown;
};

const readableBy =
  ({ overrideAccess, user }: ReadArgs) =>
  (id: string) =>
    STORED_DOCUMENTS.includes(id) && !(overrideAccess === false && user && id === UNREADABLE);

const jobFor = (documentId: string): Task => ({
  id: `job-${documentId}`,
  status: "pending",
  input: {
    collectionSlug: PAGES,
    collectionId: documentId,
    sourceLng: "en",
    targetLng: "de",
    strategy: "overwrite",
    publishOnTranslation: false,
  },
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  cancelled: false,
});

const receiptFor = (documentId: string): ProvenanceReceipt => ({
  collectionSlug: PAGES,
  documentId,
  targetLocale: "de",
  sourceLocale: "en",
  sourceFingerprint: { kind: "fields", hashes: {} },
  translatedAt: "2026-12-01T00:00:00.000Z",
  dismissedFingerprint: null,
});

function setup() {
  const payload = {
    config: { localization: { defaultLocale: "en", locales: ["en", "de"] } },
    logger: { error: vi.fn(), warn: vi.fn() },
    find: vi.fn(async (args: ReadArgs) => ({
      docs: (args.where?.id.in ?? STORED_DOCUMENTS).filter(readableBy(args)).map((id) => ({ id })),
    })),
    findByID: vi.fn(async (args: ReadArgs & { id: string }) =>
      readableBy(args)(args.id) ? { id: args.id, title: "Hello" } : null
    ),
  };

  const jobs = [jobFor("visible"), jobFor(UNREADABLE), jobFor(DELETED)];
  const runner = {
    enqueue: vi.fn().mockResolvedValue(undefined),
    cancel: vi.fn().mockResolvedValue(undefined),
    run: vi.fn().mockResolvedValue({ success: true }),
    findByCollection: vi.fn(async (_slug: CollectionSlug, filter?: TaskFilter) =>
      jobs.filter(
        (job) =>
          !filter?.documentIds || filter.documentIds.map(String).includes(job.input.collectionId)
      )
    ),
  };

  const store: ProvenanceStore = {
    upsert: vi.fn(),
    find: vi.fn(async (key) => receiptFor(key.documentId)),
    findByDocument: vi.fn(async (_collection, documentId) => [receiptFor(documentId)]),
    dismiss: vi.fn(),
    deleteByDocument: vi.fn(),
  };
  const schemaMap = new Map([[PAGES, schema]]) as CollectionSchemaMap;

  const endpoints = createTranslationRoutes({
    taskRunnerFactory: { create: () => runner as unknown as TaskRunner },
    collectionConfig: { availableCollections: new Set([PAGES]) },
    access: { check: () => true },
    settings: resolveSettings({}),
    provenanceServiceFactory: (p) => new ProvenanceService(store, schemaMap, {}, provenanceIo(p)),
  });

  const call = async (method: string, path: string, req: Partial<PayloadRequest>) => {
    const endpoint = endpoints.find((e) => e.method === method && e.path === `/translate${path}`);
    if (!endpoint) throw new Error(`no endpoint ${method} ${path}`);
    const response = await endpoint.handler({
      payload: payload as unknown as Payload,
      user: { id: 1, collection: "users" },
      ...req,
    } as PayloadRequest);
    const body = response.status === 204 ? null : await response.json();
    return { status: response.status, data: body?.data ?? body };
  };

  return { runner, store, call };
}

const json = (value: Record<string, unknown>) => ({ json: async () => value });

const enqueue = (documentId: string) =>
  json({ collection_slug: PAGES, collection_id: [documentId], source_lng: "en", target_lng: "de" });

describe("enqueue with explicit ids", () => {
  it("queues a document the caller can read", async () => {
    const { runner, call } = setup();

    const res = await call("post", "/enqueue", enqueue("visible"));

    expect(res.status).toBe(200);
    expect(runner.enqueue).toHaveBeenCalled();
  });

  it("answers 403 and queues nothing for a document the caller cannot read", async () => {
    const { runner, call } = setup();

    const res = await call("post", "/enqueue", enqueue(UNREADABLE));

    expect(res.status).toBe(403);
    expect(runner.enqueue).not.toHaveBeenCalled();
  });

  it("answers 403 and queues nothing when one of several documents is unreadable", async () => {
    const { runner, call } = setup();

    const res = await call(
      "post",
      "/enqueue",
      json({
        collection_slug: PAGES,
        collection_id: ["visible", UNREADABLE],
        source_lng: "en",
        target_lng: "de",
      })
    );

    expect(res.status).toBe(403);
    expect(runner.enqueue).not.toHaveBeenCalled();
  });
});

const runJob = (jobId: string) => ({ routeParams: { id: jobId } });

describe("run/:id", () => {
  it("runs a job whose document the caller can read", async () => {
    const { runner, call } = setup();

    const res = await call("post", "/run/:id", runJob("job-visible"));

    expect(res.status).toBe(204);
    expect(runner.run).toHaveBeenCalledWith("job-visible");
  });

  it("answers 404 and runs nothing for a job whose document the caller cannot read", async () => {
    const { runner, call } = setup();

    const res = await call("post", "/run/:id", runJob(`job-${UNREADABLE}`));

    expect(res.status).toBe(404);
    expect(runner.run).not.toHaveBeenCalled();
  });

  it("answers 404 and runs nothing for an id that is no job of a managed collection", async () => {
    const { runner, call } = setup();

    const res = await call("post", "/run/:id", runJob("job-of-another-queue"));

    expect(res.status).toBe(404);
    expect(runner.run).not.toHaveBeenCalled();
  });
});

describe("cancel", () => {
  it("cancels only the jobs whose document the caller can read", async () => {
    const { runner, call } = setup();

    const res = await call(
      "delete",
      "/cancel",
      json({ ids: ["job-visible", `job-${UNREADABLE}`] })
    );

    expect(res.status).toBe(204);
    expect(runner.cancel).toHaveBeenCalledWith(["job-visible"]);
  });
});

describe("cancel-by-collection", () => {
  it("leaves the jobs of documents the caller cannot read", async () => {
    const { runner, call } = setup();

    const res = await call("delete", "/cancel-by-collection/:collection_slug", {
      routeParams: { collection_slug: PAGES },
    });

    expect(res.status).toBe(204);
    expect(runner.cancel).toHaveBeenCalledWith(["job-visible", `job-${DELETED}`]);
  });
});

describe("document status", () => {
  const status = (documentId: string) => ({
    routeParams: { collection_slug: PAGES, collection_id: documentId },
  });

  it("reports the jobs of a document the caller can read", async () => {
    const { call } = setup();

    const res = await call("get", "/document/:collection_slug/:collection_id", status("visible"));

    expect(res.data).toHaveLength(1);
  });

  it("reports nothing for a document the caller cannot read", async () => {
    const { call } = setup();

    const res = await call("get", "/document/:collection_slug/:collection_id", status(UNREADABLE));

    expect(res.data).toEqual([]);
  });
});

describe("collection status", () => {
  it("lists only the jobs of documents the caller can read", async () => {
    const { call } = setup();

    const res = await call("get", "/collection/:collection_slug", {
      routeParams: { collection_slug: PAGES },
    });

    expect(res.data.docs.map((doc: { collection_id: string }) => doc.collection_id)).toEqual([
      "visible",
    ]);
  });
});

describe("staleness read", () => {
  const staleness = (documentId: string) => ({
    routeParams: { collection_slug: PAGES, collection_id: documentId },
  });

  it("reports the locales of a document the caller can read", async () => {
    const { call } = setup();

    const res = await call("get", "/stale/:collection_slug/:collection_id", staleness("visible"));

    expect(res.data.locales).toHaveLength(1);
  });

  it("reports nothing for a document the caller cannot read", async () => {
    const { call } = setup();

    const res = await call("get", "/stale/:collection_slug/:collection_id", staleness(UNREADABLE));

    expect(res.data.locales).toEqual([]);
  });
});

describe("staleness dismiss", () => {
  const dismiss = (documentId: string) =>
    json({ collection_slug: PAGES, collection_id: documentId, target_lng: "de" });

  it("records the dismissal for a document the caller can read", async () => {
    const { store, call } = setup();

    await call("post", "/stale/dismiss", dismiss("visible"));

    expect(store.dismiss).toHaveBeenCalled();
  });

  it("writes nothing for a document the caller cannot read", async () => {
    const { store, call } = setup();

    await call("post", "/stale/dismiss", dismiss(UNREADABLE));

    expect(store.dismiss).not.toHaveBeenCalled();
  });
});

describe("a queued job whose document was deleted", () => {
  it("is cancelled by /cancel", async () => {
    const { runner, call } = setup();

    const res = await call("delete", "/cancel", json({ ids: [`job-${DELETED}`] }));

    expect(res.status).toBe(204);
    expect(runner.cancel).toHaveBeenCalledWith([`job-${DELETED}`]);
  });

  it("is cancelled by cancel-by-collection", async () => {
    const { runner, call } = setup();

    await call("delete", "/cancel-by-collection/:collection_slug", {
      routeParams: { collection_slug: PAGES },
    });

    expect(runner.cancel).toHaveBeenCalledWith(expect.arrayContaining([`job-${DELETED}`]));
  });

  it("is not run: /run/:id answers 404", async () => {
    const { runner, call } = setup();

    const res = await call("post", "/run/:id", runJob(`job-${DELETED}`));

    expect(res.status).toBe(404);
    expect(runner.run).not.toHaveBeenCalled();
  });
});
