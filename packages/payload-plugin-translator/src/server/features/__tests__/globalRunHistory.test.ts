import type { Payload, PayloadRequest } from "payload";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { sourceFingerprinter } from "../../../core/domain/content-projection/sourceFingerprinter.js";
import type { FieldLike } from "../../../core/kernel/field-traversal/index.js";
import type { DocumentTranslationState } from "../../../types/wire/DocumentTranslationState.js";
import { evaluatorsDouble } from "../../shared/access/__tests__/fixtures/evaluatorsDouble.js";
import { inMemoryRunRecordStore } from "../../modules/runs/__tests__/fixtures/inMemoryRunRecordStore.js";
import { runRow } from "../../modules/runs/__tests__/fixtures/runRecordStore.js";
import type { RunRecord } from "../../modules/runs/index.js";
import { CancelHandler } from "../cancel/handler.js";
import { translationLanguages } from "../_lib/index.js";
import { GetDocumentStateHandler } from "../get-document-state/handler.js";
import { RunTranslationHandler } from "../run-translation/handler.js";

vi.mock("payload", async (importOriginal) => ({
  ...(await importOriginal<typeof import("payload")>()),
  docAccessOperation: vi.fn(),
  docAccessOperationGlobal: vi.fn(),
  createLocalReq: vi.fn(),
}));

const payloadModule = await import("payload");

beforeEach(() => {
  const double = evaluatorsDouble({
    collections: { header: { read: true, update: true } },
    globals: { header: { read: true, update: true } },
  });
  (payloadModule.docAccessOperation as unknown as ReturnType<typeof vi.fn>).mockImplementation(
    double.collection
  );
  (
    payloadModule.docAccessOperationGlobal as unknown as ReturnType<typeof vi.fn>
  ).mockImplementation(double.global);
  (payloadModule.createLocalReq as unknown as ReturnType<typeof vi.fn>).mockImplementation(
    async () => ({ context: {} })
  );
});

vi.mock("../../shared/access/refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

const managed = { collections: new Set(["header"]), globals: new Set(["header"]) };
const ANNA = { id: "anna", collection: "users" };
const fields: FieldLike[] = [{ name: "tagline", type: "text", localized: true }];
const schemaMap = new Map<string, FieldLike[]>([
  ["global:header", fields],
  ["header", fields],
]);

const onTheGlobal = {
  collectionSlug: "global:header",
  collectionId: "global",
} as Partial<RunRecord>;
const mine = { requesterId: "anna", requesterCollection: "users" } as Partial<RunRecord>;

const GLOBAL_DE = runRow({
  ...onTheGlobal,
  ...mine,
  handle: "g-de",
  targetLng: "de",
  queuedAt: "2026-12-10T10:00:00.000Z",
});
const GLOBAL_FR = runRow({
  ...onTheGlobal,
  ...mine,
  handle: "g-fr",
  targetLng: "fr",
  queuedAt: "2026-12-10T10:00:01.000Z",
  startedAt: "2026-12-10T10:00:02.000Z",
});
const COLLECTION_LIVE = runRow({
  ...mine,
  collectionSlug: "header" as never,
  collectionId: "1",
  handle: "c-1",
  targetLng: "de",
});

const seeded = (...rows: RunRecord[]) => {
  const store = inMemoryRunRecordStore();
  store.rows.push(...rows);
  return store;
};

const requestOf = (user: Record<string, unknown> = ANNA): PayloadRequest => {
  const payload = {
    config: {
      localization: { defaultLocale: "en", locales: ["en", "de", "fr"] },
      collections: [{ slug: "header", fields: [] }],
      globals: [{ slug: "header", fields: [{ name: "tagline", type: "text" }] }],
      blocks: [],
    },
    collections: { header: { config: { slug: "header" } } },
    globals: { config: [{ slug: "header", fields: [] }] },
    logger: { warn: vi.fn(), error: vi.fn() },
    findGlobal: vi.fn(async () => ({ tagline: "Hello" })),
    find: vi.fn(async () => ({ docs: [] })),
  } as unknown as Payload;
  return { payload, user, routeParams: { global_slug: "header" } } as unknown as PayloadRequest;
};

const runnerDouble = () => ({
  enqueue: vi.fn(),
  stop: vi.fn(async () => undefined),
  run: vi.fn(async () => ({ success: true }) as const),
});

const factoryOf = (runner: ReturnType<typeof runnerDouble>) => ({
  create: vi.fn(() => runner),
  capabilities: { stop: true, run: true },
  report: vi.fn(),
});

describe("the run history of a global that shares its slug with a collection", () => {
  it("reports both locales of the global with their own states, and nothing of the collection's run", async () => {
    const store = seeded(GLOBAL_DE, GLOBAL_FR, COLLECTION_LIVE);
    const handler = new GetDocumentStateHandler(
      {
        managed,
        schemaMap: schemaMap as never,
        fingerprintOf: sourceFingerprinter(schemaMap as never, translationLanguages()),
        holdsText: () => true,
        mayManageJobs: async () => false,
        failedWindowMs: 1000,
      },
      () => store
    );

    const response = await handler.handleGlobal(requestOf());
    const { data } = (await response.json()) as { data: DocumentTranslationState };

    expect(response.status).toBe(200);
    expect(data.locales.map((one) => `${one.locale}:${one.run?.status ?? "none"}`)).toEqual([
      "de:queued",
      "fr:running",
    ]);
  });

  it("starts the global's newest run, never the collection's", async () => {
    const store = seeded(GLOBAL_DE, GLOBAL_FR, COLLECTION_LIVE);
    const runner = runnerDouble();
    const handler = new RunTranslationHandler(
      { managed, mayManageJobs: async () => true },
      factoryOf(runner),
      () => store
    );

    const response = await handler.handleGlobal(requestOf());

    expect(response.status).toBeLessThan(300);
    expect(runner.run).toHaveBeenCalledTimes(1);
    expect(["g-de", "g-fr"]).toContain((runner.run.mock.calls as unknown as string[][])[0]?.[0]);
  });

  it("cancels the global's live runs only, and answers whether any was refused", async () => {
    const store = seeded(GLOBAL_DE, GLOBAL_FR, COLLECTION_LIVE);
    const runner = runnerDouble();
    const handler = new CancelHandler(
      {
        managed,
        maxDocumentsPerRequest: 100,
        mayTranslateInBulk: async () => true,
        mayManageJobs: async () => true,
      },
      factoryOf(runner),
      () => store
    );

    const response = await handler.handleGlobal(requestOf());

    expect(await response.json()).toEqual({ data: { refused: false } });
    const stopped = (runner.stop.mock.calls as unknown as string[][][]).flatMap(
      ([handles]) => handles
    );
    expect(stopped.sort()).toEqual(["g-de", "g-fr"]);
    expect(stopped).not.toContain("c-1");
  });

  it("refuses to cancel a run its owner did not start when the right to manage jobs is refused, and leaves it", async () => {
    const someoneElses = { ...GLOBAL_DE, requesterId: "bob" } as RunRecord;
    const store = seeded(someoneElses, COLLECTION_LIVE);
    const runner = runnerDouble();
    const handler = new CancelHandler(
      {
        managed,
        maxDocumentsPerRequest: 100,
        mayTranslateInBulk: async () => true,
        mayManageJobs: async () => false,
      },
      factoryOf(runner),
      () => store
    );

    const response = await handler.handleGlobal(requestOf());

    expect(await response.json()).toEqual({ data: { refused: true } });
    const stopped = (runner.stop.mock.calls as unknown as string[][][]).flatMap(
      ([handles]) => handles
    );
    expect(stopped).not.toContain("g-de");
    expect(store.rows.find((row) => row.handle === "g-de")?.settledAt).toBeNull();
  });
});
