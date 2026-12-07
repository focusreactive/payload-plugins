import { describe, expect, it, vi } from "vitest";
import type { CollectionSlug, PayloadRequest } from "payload";

import { sourceFingerprinter } from "../../../../core/domain/content-projection/sourceFingerprinter.js";
import type { ProvenanceReceipt } from "../../../../core/domain/provenance/index.js";
import type { FieldLike } from "../../../../core/kernel/field-traversal/index.js";
import type { DocumentTranslationState } from "../../../../types/wire/DocumentTranslationState.js";
import { storeDouble, runRow } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import type { TaskRunner, TaskRunnerFactory } from "../../../modules/task-runner/index.js";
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
  sourceFingerprint: fingerprintOf("posts", DOCUMENT),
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
      availableCollections: new Set(["posts"] as CollectionSlug[]),
      schemaMap,
      fingerprintOf,
      holdsText: () => true,
      failedWindowMs: WINDOW_MS,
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
        availableCollections: new Set(),
        schemaMap,
        fingerprintOf,
        holdsText: () => true,
        failedWindowMs: WINDOW_MS,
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
    expect(body.collection).toBe("posts");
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

describe("a locale translated from another locale than the panel's source", () => {
  const FRENCH = { id: "doc-1", title: "Un titre", summary: "Un résumé" };
  const fromFrench = receipt({
    sourceLocale: "fr",
    sourceFingerprint: fingerprintOf("posts", FRENCH),
  });

  it("stands against the locale it was translated from, so a fresh translation reads current", async () => {
    const { body } = await answer({
      holding: ["de"],
      receipts: [fromFrench],
      otherLocales: { fr: FRENCH },
    });

    expect(body.locales[0]?.content).toStrictEqual({
      kind: "tracked",
      verdicts: { title: "current", summary: "current" },
      translatedAt: AT,
      sourceLocale: "fr",
    });
  });

  it("drifts only the leaf its own source changed", async () => {
    const { body } = await answer({
      holding: ["de"],
      receipts: [fromFrench],
      otherLocales: { fr: { ...FRENCH, title: "Un nouveau titre" } },
    });

    expect(body.locales[0]?.content).toMatchObject({
      verdicts: { title: "drifted", summary: "current" },
    });
  });

  it("does not drift when only the panel's source changed", async () => {
    const { body } = await answer({
      document: { ...DOCUMENT, title: "A new English title" },
      holding: ["de"],
      receipts: [fromFrench],
      otherLocales: { fr: FRENCH },
    });

    expect(body.locales[0]?.content).toMatchObject({
      verdicts: { title: "current", summary: "current" },
    });
  });

  it("owes every leaf the run covered, and says so in the log, when its source cannot be read", async () => {
    const world: World = { holding: ["de"], receipts: [fromFrench], otherLocales: { fr: null } };
    const request = requestFor(world);

    const response = await handlerFor(world).handle(request);
    const { data } = (await response.json()) as { data: DocumentTranslationState };

    expect(data.locales[0]?.content).toMatchObject({
      verdicts: { title: "unanswered", summary: "unanswered" },
      sourceLocale: "fr",
    });
    expect(request.payload.logger.warn).toHaveBeenCalledOnce();
  });

  it("reads each source locale once, however many locales were translated from it", async () => {
    const world: World = {
      holding: ["de", "es"],
      localization: { defaultLocale: "en", locales: ["en", "de", "fr", "es"] },
      receipts: [fromFrench, { ...fromFrench, targetLocale: "es" }],
      otherLocales: { fr: FRENCH },
    };
    const request = requestFor(world);

    await handlerFor(world).handle(request);

    const frenchReads = vi
      .mocked(request.payload.findByID)
      .mock.calls.filter(([query]) => query.locale === "fr");
    expect(frenchReads).toHaveLength(1);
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
    error: "the first run's failure",
  });
  const failedFrench = runRow({
    ...byAnna,
    handle: "second",
    targetLng: "fr",
    outcome: "failed",
    queuedAt: LATER,
    settledAt: LATER,
    error: "the second run's failure",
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
        availableCollections: new Set(["posts"] as CollectionSlug[]),
        access: {
          translate: () => true,
          translateInBulk: () => true,
          publish: () => true,
          manageJobs: () => true,
        },
      },
      runners,
      () => storeDouble({ findByDocument: vi.fn().mockResolvedValue(rows) })
    );
    await handler.handle({
      payload: {},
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
      failedLocale: "fr",
      message: "the second run's failure",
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
