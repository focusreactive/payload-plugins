import { describe, expect, it, vi } from "vitest";
import type { CollectionSlug, PayloadRequest } from "payload";

import { sourceFingerprinter } from "../../../../core/domain/content-projection/sourceFingerprinter.js";
import type { ProvenanceReceipt } from "../../../../core/domain/provenance/index.js";
import type { FieldLike } from "../../../../core/kernel/field-traversal/index.js";
import type { DocumentTranslationState } from "../../../../types/wire/DocumentTranslationState.js";
import { storeDouble, runRow } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import type { TaskRunner, TaskRunnerFactory } from "../../../modules/task-runner/index.js";
import { reasonText } from "../../../shared/http/index.js";
import { translationLanguages } from "../../_lib/index.js";
import { RunTranslationHandler } from "../../run-translation/handler.js";
import { GetDocumentStateHandler } from "../handler.js";

vi.mock("../../../shared/access/refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

const fields: FieldLike[] = [
  { name: "title", type: "text", localized: true },
  { name: "summary", type: "text", localized: true },
];

const DOCUMENT = { id: "doc-1", title: "An English title", summary: "An English summary" };
const AT = "2026-11-01T09:00:00.000Z";
const WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

const schemaMap = new Map([["posts" as CollectionSlug, fields]]);
const fingerprintOf = sourceFingerprinter(schemaMap, translationLanguages());

const receipt = (over: Partial<ProvenanceReceipt> = {}): ProvenanceReceipt => ({
  collectionSlug: "posts",
  documentId: "doc-1",
  targetLocale: "de",
  sourceLocale: "en",
  sourceFingerprint: fingerprintOf({ kind: "collection", collection: "posts", id: "1" }, DOCUMENT),
  translatedAt: AT,
  ...over,
});

type World = {
  document?: Record<string, unknown> | null;
  /** The document as each locale other than the panel's source reads; `null` where it cannot be read. */
  otherLocales?: Record<string, Record<string, unknown> | null>;
  holding?: readonly string[];
  receipts?: ProvenanceReceipt[];
  rows?: ReturnType<typeof runRow>[];
  localization?: unknown;
};

const requestFor = (world: World): PayloadRequest => {
  const document = world.document === undefined ? DOCUMENT : world.document;
  const payload = {
    collections: {},
    config: {
      localization:
        world.localization === undefined
          ? { defaultLocale: "en", locales: ["en", "de", "fr"] }
          : world.localization,
      collections: [
        {
          slug: "posts",
          fields: [
            { name: "title", type: "text", label: "Title", required: true },
            { name: "summary", type: "text" },
          ],
        },
      ],
      blocks: [],
    },
    logger: { warn: vi.fn() },
    findByID: vi.fn(async ({ locale }: { locale: string }) => {
      const other = world.otherLocales?.[locale];
      return other === undefined ? document : other;
    }),
    find: vi.fn(async ({ locale }: { locale: string }) => ({
      docs: (world.holding ?? []).includes(locale) ? [{ id: "doc-1" }] : [],
    })),
  };
  return {
    payload,
    user: null,
    routeParams: { collection_slug: "posts", collection_id: "doc-1" },
  } as unknown as PayloadRequest;
};

const handlerFor = (world: World, keepsRecords = true) =>
  new GetDocumentStateHandler(
    {
      managed: { collections: new Set(["posts"] as CollectionSlug[]), globals: new Set<string>() },
      schemaMap,
      fingerprintOf,
      holdsText: () => true,
      failedWindowMs: WINDOW_MS,
      mayManageJobs: async () => false,
      ...(keepsRecords
        ? {
            provenance: {
              storeFactory: () =>
                ({
                  findByDocument: async () => world.receipts ?? [],
                }) as never,
              stalenessFactory: () => null as never,
            },
          }
        : {}),
    },
    () =>
      storeDouble({
        findByDocument: vi.fn().mockResolvedValue(world.rows ?? []),
        findLiveOrUndeliveredSince: vi
          .fn()
          .mockResolvedValue((world.rows ?? []).filter((row) => row.outcome !== "delivered")),
        findDeliveredSince: vi
          .fn()
          .mockResolvedValue((world.rows ?? []).filter((row) => row.outcome === "delivered")),
      })
  );

const answer = async (world: World, keepsRecords = true) => {
  const response = await handlerFor(world, keepsRecords).handle(requestFor(world));
  const payload = (await response.json()) as { data: DocumentTranslationState; message?: string };
  return { status: response.status, body: payload.data, message: payload.message };
};

describe("refusing to answer", () => {
  it("refuses a collection it does not manage", async () => {
    const handler = new GetDocumentStateHandler(
      {
        managed: { collections: new Set(), globals: new Set<string>() },
        schemaMap,
        fingerprintOf,
        holdsText: () => true,
        failedWindowMs: WINDOW_MS,
        mayManageJobs: async () => false,
      },
      () => storeDouble()
    );

    const response = await handler.handle(requestFor({}));

    expect(response.status).toBe(400);
    expect((await response.json()).message).toContain("not available for translation");
  });

  it("refuses a host with no localization, since there is no locale to answer about", async () => {
    const { status, message } = await answer({ localization: false });

    expect(status).toBe(400);
    expect(message).toContain("Localization is not");
  });

  it("answers 404 for a document the read did not produce, absent or unreadable alike", async () => {
    const { status } = await answer({ document: null });

    expect(status).toBe(404);
  });
});

describe("what the answer carries about the document", () => {
  it("names the source locale, the shape and the fields nothing translates", async () => {
    const { status, body } = await answer({});

    expect(status).toBe(200);
    expect(body.sourceLocale).toBe("en");
    expect(body).toMatchObject({ collection: "posts", id: "doc-1" });
    expect(body.tree).toStrictEqual([
      { kind: "leaf", label: "Title", address: "title", required: true },
      { kind: "leaf", label: "Summary", address: "summary", required: false },
    ]);
    expect(body.excluded).toStrictEqual([]);
  });

  it("answers about every locale but the source", async () => {
    const { body } = await answer({});

    expect(body.locales.map((one) => one.locale)).toStrictEqual(["de", "fr"]);
  });
});

describe("what the answer carries about each locale", () => {
  it("reads a locale holding nothing as empty", async () => {
    const { body } = await answer({ holding: [] });

    expect(body.locales[0]?.content).toStrictEqual({ kind: "empty" });
  });

  it("reads a locale holding content with no record as written by hand", async () => {
    const { body } = await answer({ holding: ["de"] });

    expect(body.locales[0]?.content).toStrictEqual({ kind: "untracked" });
  });

  it("reads a recorded locale as tracked, with a verdict per leaf", async () => {
    const { body } = await answer({ holding: ["de"], receipts: [receipt()] });

    expect(body.locales[0]?.content).toStrictEqual({
      kind: "tracked",
      verdicts: { title: "current", summary: "current" },
      translatedAt: AT,
      sourceLocale: "en",
    });
  });

  it("reads content as filled where the installation keeps no records", async () => {
    const { body } = await answer({ holding: ["de"] }, false);

    expect(body.locales[0]?.content).toStrictEqual({ kind: "filled" });
  });

  it("carries a failure no later run replaced", async () => {
    const { body } = await answer({
      rows: [runRow({ targetLng: "de", outcome: "failed", settledAt: AT, error: "no answer" })],
    });

    expect(body.locales[0]?.run).toMatchObject({ status: "failed" });
  });

  it("carries no run once a later delivered run replaced a failure", async () => {
    const { body } = await answer({
      rows: [
        runRow({
          handle: "first",
          targetLng: "de",
          outcome: "failed",
          queuedAt: "2026-11-01T09:00:00.000Z",
          settledAt: "2026-11-01T09:01:00.000Z",
        }),
        runRow({
          handle: "again",
          targetLng: "de",
          outcome: "delivered",
          queuedAt: "2026-11-01T10:00:00.000Z",
          settledAt: "2026-11-01T10:01:00.000Z",
        }),
      ],
    });

    expect(body.locales[0]?.run).toBeNull();
  });

  it("carries the run a locale is waiting on, and nothing where none is", async () => {
    const { body } = await answer({ rows: [runRow({ targetLng: "de" })] });

    expect(body.locales[0]?.run).toMatchObject({ status: "queued", locales: ["de"] });
    expect(body.locales[1]?.run).toBeNull();
  });
});

const frenchContentOf = (body: DocumentTranslationState) => {
  return body.locales.find((one) => one.locale === "fr")?.content;
};

describe("a locale translated from a former original is judged against the current original", () => {
  const ENGLISH = { id: "doc-1", title: "An English title", summary: "Acme" };
  const GERMAN = { id: "doc-1", title: "Ein deutscher Titel", summary: "Acme" };
  const afterTheSwitch = { defaultLocale: "de", locales: ["en", "de", "fr"] };
  const fromEnglish = receipt({
    targetLocale: "fr",
    sourceLocale: "en",
    sourceFingerprint: fingerprintOf({ kind: "collection", collection: "posts", id: "1" }, ENGLISH),
  });

  it("current original: a leaf whose text differs reads drifted, an identical one current", async () => {
    const { body } = await answer({
      localization: afterTheSwitch,
      document: GERMAN,
      otherLocales: { en: ENGLISH },
      holding: ["fr"],
      receipts: [fromEnglish],
    });

    expect(frenchContentOf(body)).toStrictEqual({
      kind: "tracked",
      verdicts: { title: "drifted", summary: "current" },
      translatedAt: AT,
      sourceLocale: "en",
    });
  });

  it("current original: an edit of the former original moves nothing", async () => {
    const { body } = await answer({
      localization: afterTheSwitch,
      document: GERMAN,
      otherLocales: { en: { ...ENGLISH, summary: "Acme, edited in English" } },
      holding: ["fr"],
      receipts: [fromEnglish],
    });

    expect(frenchContentOf(body)).toMatchObject({
      verdicts: { title: "drifted", summary: "current" },
    });
  });

  it("current original: reads each target locale once and no locale only a receipt names", async () => {
    const world: World = {
      holding: ["de", "es"],
      localization: { defaultLocale: "en", locales: ["en", "de", "fr", "es"] },
      receipts: [
        receipt({ sourceLocale: "fr" }),
        receipt({ targetLocale: "es", sourceLocale: "fr" }),
      ],
    };
    const request = requestFor(world);

    await handlerFor(world).handle(request);

    const reads = vi.mocked(request.payload.findByID).mock.calls.map(([query]) => query.locale);
    expect([...reads].sort()).toStrictEqual(["de", "en", "es", "fr"]);
  });

  it("no longer configured: a receipt naming a removed locale is judged without reading it or warning", async () => {
    const world: World = {
      document: { ...DOCUMENT, title: "A new English title" },
      holding: ["de"],
      receipts: [receipt({ sourceLocale: "xx" })],
    };
    const request = requestFor(world);

    const response = await handlerFor(world).handle(request);
    const { data } = (await response.json()) as { data: DocumentTranslationState };

    expect(response.status).toBe(200);
    expect(data.locales[0]?.content).toMatchObject({
      verdicts: { title: "drifted", summary: "current" },
      sourceLocale: "xx",
    });
    const reads = vi.mocked(request.payload.findByID).mock.calls.map(([query]) => query.locale);
    expect(reads).not.toContain("xx");
    expect(request.payload.logger.warn).not.toHaveBeenCalled();
  });
});

describe("the document's run", () => {
  const EARLIER = "2026-11-01T09:00:00.000Z";
  const LATER = "2026-11-01T10:00:00.000Z";
  const byAnna = { requesterId: "anna", requesterCollection: "users" };
  const failedGerman = runRow({
    ...byAnna,
    handle: "first",
    targetLng: "de",
    outcome: "failed",
    queuedAt: EARLIER,
    settledAt: EARLIER,
    error: "service-error",
  });
  const failedFrench = runRow({
    ...byAnna,
    handle: "second",
    targetLng: "fr",
    outcome: "failed",
    queuedAt: LATER,
    settledAt: LATER,
    error: "rate-limited",
  });

  const handleRunNowRepeats = async (rows: ReturnType<typeof runRow>[]) => {
    const runner: TaskRunner = {
      enqueue: vi.fn(),
      stop: vi.fn(),
      run: vi.fn().mockResolvedValue({ success: true }),
    };
    const runners: TaskRunnerFactory = {
      create: vi.fn().mockReturnValue(runner),
      capabilities: { stop: true, run: true },
      report: vi.fn(),
    };
    const handler = new RunTranslationHandler(
      {
        managed: {
          collections: new Set(["posts"] as CollectionSlug[]),
          globals: new Set<string>(),
        },
        mayManageJobs: async () => true,
      },
      runners,
      () => storeDouble({ findByDocument: vi.fn().mockResolvedValue(rows) })
    );
    await handler.handle({
      payload: {
        config: { localization: { defaultLocale: "en", locales: ["en", "de"] } },
        collections: {},
        findByID: async () => ({ id: "d1" }),
      },
      user: { id: "anna", collection: "users" },
      routeParams: { collection_slug: "posts", collection_id: "doc-1" },
    } as unknown as PayloadRequest);
    return vi.mocked(runner.run!).mock.calls[0]?.[0];
  };

  it("is the run run-now repeats, read from the same rows", async () => {
    const rows = [failedGerman, failedFrench];

    const { body } = await answer({ rows });
    const repeatedHandle = await handleRunNowRepeats(rows);
    const repeated = rows.find((row) => row.handle === repeatedHandle);

    expect(repeated?.handle).toBe("second");
    expect(body.run?.queuedAt).toBe(repeated?.queuedAt);
  });

  it("shows only the newest of two ended runs, never a mix of the two", async () => {
    const { body } = await answer({ rows: [failedGerman, failedFrench] });

    expect(body.run).toStrictEqual({
      status: "failed",
      locales: ["fr"],
      queuedAt: LATER,
      undelivered: ["fr"],
      may: { run: false, cancel: false },
      failedLocale: "fr",
      message: reasonText("rate-limited"),
    });
    expect(body.locales[0]?.run).toMatchObject({ status: "failed" });
  });

  it("is none once a newer run was cancelled, though a locale still shows the older failure", async () => {
    const cancelled = runRow({
      handle: "second",
      targetLng: "fr",
      outcome: "cancelled",
      queuedAt: LATER,
      settledAt: LATER,
    });

    const { body } = await answer({ rows: [failedGerman, cancelled] });

    expect(body.run).toBeNull();
    expect(body.locales[0]?.run).toMatchObject({ status: "failed" });
  });

  it("is none once the newest run delivered", async () => {
    const delivered = runRow({
      handle: "second",
      targetLng: "fr",
      outcome: "delivered",
      queuedAt: LATER,
      settledAt: LATER,
    });

    const { body } = await answer({ rows: [failedGerman, delivered] });

    expect(body.run).toBeNull();
  });

  it("is the run a locale is waiting on, while it is queued", async () => {
    const { body } = await answer({ rows: [runRow({ targetLng: "de" })] });

    expect(body.run).toMatchObject({ status: "queued", locales: ["de"], undelivered: ["de"] });
  });

  it("counts a locale the live run already delivered, which the windowed read leaves out", async () => {
    const rows = [
      runRow({ targetLng: "de", outcome: "delivered", startedAt: EARLIER, settledAt: EARLIER }),
      runRow({ targetLng: "fr", startedAt: EARLIER }),
    ];

    const { body } = await answer({ rows });

    expect(body.run).toMatchObject({
      status: "running",
      locales: ["de", "fr"],
      undelivered: ["fr"],
      current: "fr",
    });
  });
});
