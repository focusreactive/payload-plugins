import type { Endpoint, Payload, PayloadRequest } from "payload";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { resolveSettings } from "../../../settings";
import { evaluatorsDouble } from "../../shared/access/__tests__/fixtures/evaluatorsDouble";
import { storeDouble } from "../../modules/runs/__tests__/fixtures/runRecordStore";
import { createTranslationRoutes } from "../createTranslationRoutes";
import { createDismissStalenessRoute, createGetDocumentStalenessRoute } from "../staleness/route";
import { checksGranted, served } from "./served";

vi.mock("payload", async (importOriginal) => ({
  ...(await importOriginal<typeof import("payload")>()),
  docAccessOperation: vi.fn(),
  docAccessOperationGlobal: vi.fn(),
  createLocalReq: vi.fn(),
}));

const payloadModule = await import("payload");
const collectionEvaluator = payloadModule.docAccessOperation as unknown as ReturnType<typeof vi.fn>;
const globalEvaluator = payloadModule.docAccessOperationGlobal as unknown as ReturnType<
  typeof vi.fn
>;
const localReq = payloadModule.createLocalReq as unknown as ReturnType<typeof vi.fn>;

const managed = { collections: new Set(["header"]), globals: new Set(["header"]) };
const USER = { id: "anna", collection: "users" };

const world = (readable: boolean) => {
  const store = storeDouble();
  const runner = {
    enqueue: vi.fn(async () => []),
    stop: vi.fn(async () => undefined),
    run: vi.fn(async () => ({ success: true }) as const),
  };
  const stalenessFactory = vi.fn(() => ({
    dismiss: vi.fn(async () => "kept"),
    getStaleness: vi.fn(async () => []),
  }));
  const routes = served([
    ...createTranslationRoutes({
      taskRunnerFactory: {
        create: vi.fn(() => runner),
        capabilities: { stop: true, run: true },
        report: vi.fn(),
      },
      runRecordStoreFactory: () => store,
      managed,
      schemaMap: new Map(),
      state: { fingerprintOf: () => null },
      canHoldText: () => true,
      holdsText: () => true,
      checks: checksGranted,
      settings: resolveSettings({}),
    }),
    ...createGetDocumentStalenessRoute({ managed, stalenessFactory: stalenessFactory as never }),
    ...createDismissStalenessRoute({ managed, stalenessFactory: stalenessFactory as never }),
  ]);
  const findByID = vi.fn(async () => (readable ? { id: "1" } : null));
  const findGlobal = vi.fn(async () => (readable ? { tagline: "x" } : null));
  const update = vi.fn();
  const updateGlobal = vi.fn();
  const payload = {
    config: {
      localization: { defaultLocale: "en", locales: ["en", "de"] },
      collections: [{ slug: "header", fields: [] }],
      globals: [{ slug: "header", fields: [] }],
      blocks: [],
    },
    collections: { header: { config: { slug: "header" } } },
    globals: { config: [{ slug: "header" }] },
    logger: { error: vi.fn(), warn: vi.fn() },
    findByID,
    findGlobal,
    find: vi.fn(async () => ({ docs: [], totalDocs: 0 })),
    update,
    updateGlobal,
    create: vi.fn(),
    jobs: { queue: vi.fn() },
  } as unknown as Payload;
  return {
    routes,
    runner,
    store,
    payload,
    writes: { update, updateGlobal, create: payload.create },
  };
};

const call = async (
  { routes, payload }: { routes: Endpoint[]; payload: Payload },
  route: [string, string],
  routeParams: Record<string, string>,
  body: unknown = {}
) => {
  const endpoint = routes.find((one) => one.method === route[0] && one.path === route[1]);
  if (!endpoint) throw new Error(`no route ${route.join(" ")}`);
  const response = await endpoint.handler({
    headers: new Headers({ "content-type": "application/json" }),
    user: USER,
    payload,
    routeParams,
    searchParams: new URLSearchParams(),
    json: async () => body,
  } as unknown as PayloadRequest);
  return response.status;
};

const grants = async (answers: Parameters<typeof evaluatorsDouble>[0]) => {
  const double = evaluatorsDouble(answers);
  collectionEvaluator.mockImplementation(double.collection);
  globalEvaluator.mockImplementation(double.global);
  localReq.mockImplementation(async () => ({ context: {} }));
};

const ONLY_THE_COLLECTION = {
  collections: { header: { read: true, update: true } },
  globals: { header: { read: true } },
};

const G = "/translator/global/:global_slug";

describe("a user who may update the collection `header` but not the global `header`", () => {
  beforeEach(() => vi.clearAllMocks());

  it("is refused 403 on the global's dismiss, and nothing is written", async () => {
    await grants(ONLY_THE_COLLECTION);
    const { routes, payload, writes } = world(true);

    const status = await call(
      { routes, payload },
      ["post", `${G}/stale/dismiss`],
      { global_slug: "header" },
      { target_lng: "de" }
    );

    expect(status).toBe(403);
    expect(writes.update).not.toHaveBeenCalled();
    expect(writes.updateGlobal).not.toHaveBeenCalled();
  });

  it("is accepted on the dismiss of the collection of the same slug", async () => {
    await grants(ONLY_THE_COLLECTION);
    const { routes, payload } = world(true);

    const status = await call(
      { routes, payload },
      ["post", "/translator/stale/dismiss"],
      {},
      { collection_slug: "header", collection_id: "1", target_lng: "de" }
    );

    expect(status).toBe(200);
  });

  it("is refused on the global's enqueue: nothing is queued, no run record is written", async () => {
    await grants(ONLY_THE_COLLECTION);
    const { routes, payload, runner, store } = world(true);

    const response = await call(
      { routes, payload },
      ["post", `${G}/enqueue`],
      { global_slug: "header" },
      { target_lng: "de" }
    );

    expect(response).toBe(200);
    const queuedWork = runner.enqueue.mock.calls.flatMap(
      (args) => (args as unknown as unknown[][])[0] ?? []
    );
    expect(queuedWork).toEqual([]);
    expect(store.recordQueued).not.toHaveBeenCalled();
  });
});

describe("a user with no read on the global", () => {
  beforeEach(() => vi.clearAllMocks());

  it("gets 404 on the state of it", async () => {
    await grants({ globals: { header: {} } });
    const { routes, payload } = world(false);

    expect(
      await call({ routes, payload }, ["get", `${G}/document-state`], { global_slug: "header" })
    ).toBe(404);
  });

  it.each([["document"], ["stale"]])(
    "is told nothing by %s, which answers an empty 200 as for a collection document, and no record is read",
    async (leaf) => {
      await grants({ globals: { header: {} } });
      const { routes, payload, store } = world(false);

      const status = await call({ routes, payload }, ["get", `${G}/${leaf}`], {
        global_slug: "header",
      });

      expect(status).toBe(200);
      expect(store.findByDocument).not.toHaveBeenCalled();
    }
  );
});
