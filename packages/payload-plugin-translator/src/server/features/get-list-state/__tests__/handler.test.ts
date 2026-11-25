import { describe, expect, it, vi } from "vitest";
import type { CollectionSlug, PayloadRequest } from "payload";

import { AUTO_TRANSLATE_CUSTOM_KEY } from "../../../../core/domain/auto-translate/index.js";
import type { ProvenanceReceipt } from "../../../../core/domain/provenance/index.js";
import type { ListTranslationState } from "../../../../types/wire/ListTranslationState.js";
import { runRow, storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import { GetListStateHandler } from "../handler.js";
import { MOST_IDS_A_PAGE_MAY_ASK_ABOUT } from "../model.js";

const AT = "2026-11-01T09:00:00.000Z";

const receipt = (documentId: string, targetLocale: string): ProvenanceReceipt => ({
  collectionSlug: "posts",
  documentId,
  targetLocale,
  sourceLocale: "en",
  sourceFingerprint: null,
  translatedAt: AT,
});

type World = {
  ids?: string;
  visible?: string[];
  holding?: Record<string, string[]>;
  receipts?: ProvenanceReceipt[];
  rows?: ReturnType<typeof runRow>[];
  localization?: unknown;
  collectionCustom?: Record<string, unknown>;
};

const requestFor = (world: World): PayloadRequest => {
  const visible = world.visible ?? ["doc-1", "doc-2"];
  const payload = {
    collections: {},
    config: {
      localization:
        world.localization === undefined
          ? { defaultLocale: "en", locales: ["en", "de"] }
          : world.localization,
      collections: [
        {
          slug: "posts",
          fields: [{ name: "title", type: "text" }],
          ...(world.collectionCustom ? { custom: world.collectionCustom } : {}),
        },
      ],
      blocks: [],
    },
    find: vi.fn(async ({ locale, select }: { locale?: string; select?: unknown }) => {
      if (select && locale === undefined) return { docs: visible.map((id) => ({ id })) };
      return { docs: (world.holding?.[locale ?? ""] ?? []).map((id) => ({ id })) };
    }),
  };
  return {
    payload,
    user: null,
    routeParams: { collection_slug: "posts" },
    searchParams: new URLSearchParams(world.ids === undefined ? "ids=doc-1,doc-2" : world.ids),
  } as unknown as PayloadRequest;
};

const handlerFor = (world: World, keepsRecords = true) =>
  new GetListStateHandler(
    {
      availableCollections: new Set(["posts"] as CollectionSlug[]),
      holdsText: () => true,
      failedWindowMs: 60_000,
      ...(keepsRecords
        ? {
            provenance: {
              storeFactory: () =>
                ({
                  findByDocuments: async () => world.receipts ?? [],
                  findByDocument: async () => world.receipts ?? [],
                }) as never,
              stalenessFactory: () => null as never,
            },
          }
        : {}),
    },
    () =>
      storeDouble({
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
  const body = (await response.json()) as { data: ListTranslationState; message?: string };
  return { status: response.status, body: body.data, message: body.message };
};

describe("which rows a list answers about", () => {
  it("answers only the ids asked for, in the order asked", async () => {
    const { status, body } = await answer({ ids: "ids=doc-2,doc-1" });

    expect(status).toBe(200);
    expect(body.collection).toBe("posts");
    expect(body.docs.map((doc) => doc.id)).toStrictEqual(["doc-2", "doc-1"]);
  });

  it("leaves out an id the caller may not read, rather than refusing the page", async () => {
    const { status, body } = await answer({ visible: ["doc-1"] });

    expect(status).toBe(200);
    expect(body.docs.map((doc) => doc.id)).toStrictEqual(["doc-1"]);
  });

  it("asks about each id once, however often it is named", async () => {
    const { body } = await answer({ ids: "ids=doc-1,doc-1,doc-2" });

    expect(body.docs.map((doc) => doc.id)).toStrictEqual(["doc-1", "doc-2"]);
  });

  it("answers about no document where none was asked about", async () => {
    const { status, body } = await answer({ ids: "" });

    expect(status).toBe(200);
    expect(body.docs).toStrictEqual([]);
  });

  it("refuses a page bigger than one, rather than cutting it short", async () => {
    const tooMany = Array.from({ length: MOST_IDS_A_PAGE_MAY_ASK_ABOUT + 1 }, (_, i) => `d${i}`);

    const { status } = await answer({ ids: `ids=${tooMany.join(",")}` });

    expect(status).toBe(400);
  });

  it("answers about every locale but the project default, whatever locale auto-translate reads from", async () => {
    const { body } = await answer({
      localization: { defaultLocale: "en", locales: ["en", "de", "fr"] },
      collectionCustom: { [AUTO_TRANSLATE_CUSTOM_KEY]: { sourceLocale: "fr", targets: ["de"] } },
    });

    expect(body.docs[0]?.locales.map((one) => one.locale)).toStrictEqual(["de", "fr"]);
  });

  it("refuses a collection it does not manage, and a host with no localization", async () => {
    const unmanaged = new GetListStateHandler(
      { availableCollections: new Set(), holdsText: () => true, failedWindowMs: 0 },
      () => storeDouble()
    );

    expect((await unmanaged.handle(requestFor({}))).status).toBe(400);
    expect((await answer({ localization: false })).status).toBe(400);
  });
});

describe("what a row says about a locale", () => {
  it("says empty where the locale holds nothing", async () => {
    const { body } = await answer({ holding: {} });

    expect(body.docs[0]?.locales).toStrictEqual([
      { locale: "de", content: { kind: "empty" }, run: null },
    ]);
  });

  it("says filled, and names when a run last wrote it", async () => {
    const { body } = await answer({
      holding: { de: ["doc-1"] },
      receipts: [receipt("doc-1", "de")],
    });

    expect(body.docs[0]?.locales[0]?.content).toStrictEqual({ kind: "filled", translatedAt: AT });
  });

  it("names no time where the installation keeps no records", async () => {
    const { body } = await answer({ holding: { de: ["doc-1"] } }, false);

    expect(body.docs[0]?.locales[0]?.content).toStrictEqual({
      kind: "filled",
      translatedAt: null,
    });
  });

  it("carries a live run", async () => {
    const { body } = await answer({ rows: [runRow({ collectionId: "doc-1", targetLng: "de" })] });

    expect(body.docs[0]?.locales[0]?.run).toMatchObject({ status: "queued" });
    expect(body.docs[1]?.locales[0]?.run).toBeNull();
  });

  it("carries a failure that settled inside the window", async () => {
    const { body } = await answer({
      rows: [
        runRow({
          collectionId: "doc-2",
          targetLng: "de",
          outcome: "failed",
          settledAt: AT,
          error: "no answer",
        }),
      ],
    });

    expect(body.docs[1]?.locales[0]?.run).toMatchObject({ status: "failed" });
  });

  it("carries no run once a later delivered run replaced a failure", async () => {
    const { body } = await answer({
      rows: [
        runRow({
          handle: "first",
          collectionId: "doc-2",
          targetLng: "de",
          outcome: "failed",
          queuedAt: "2026-11-01T09:00:00.000Z",
          settledAt: "2026-11-01T09:01:00.000Z",
        }),
        runRow({
          handle: "again",
          collectionId: "doc-2",
          targetLng: "de",
          outcome: "delivered",
          queuedAt: "2026-11-01T10:00:00.000Z",
          settledAt: "2026-11-01T10:01:00.000Z",
        }),
      ],
    });

    expect(body.docs[1]?.locales[0]?.run).toBeNull();
  });
});
