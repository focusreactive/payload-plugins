import { describe, expect, it, vi } from "vitest";
import type { CollectionSlug, PayloadRequest } from "payload";

import type { ProvenanceReceipt } from "../../../../core/domain/provenance/index.js";
import type { FieldLike } from "../../../../core/kernel/field-traversal/index.js";
import {
  MOST_IDS_A_PAGE_MAY_ASK_ABOUT,
  type ListTranslationState,
} from "../../../../types/wire/ListTranslationState.js";
import type { DocumentId, LocaleCode } from "../../../../types/wire/primitives.js";
import { runRow, storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import { GetListStateHandler } from "../handler.js";

const AT = "2026-11-01T09:00:00.000Z";

const receipt = (documentId: string, targetLocale: string): ProvenanceReceipt => ({
  collectionSlug: "posts",
  documentId,
  targetLocale,
  sourceLocale: "en",
  sourceFingerprint: null,
  translatedAt: AT,
});

const LINK = "translatorKitSource";

const schema: FieldLike[] = [
  { type: "text", name: "title", localized: true },
  {
    type: "blocks",
    name: "sections",
    localized: true,
    blocks: [{ slug: "hero", fields: [{ type: "text", name: "heading", localized: true }] }],
  },
];

const SOURCE_SECTIONS = [{ id: "a1", blockType: "hero", heading: "Alpha" }];
const UNLINKED = [{ id: "x1", blockType: "hero", heading: "Eigener Held" }];
const LINKED = [{ id: "x1", blockType: "hero", heading: "de:Alpha", [LINK]: "a1" }];

type World = {
  ids?: string;
  asksForUnmatched?: boolean;
  drafts?: Record<LocaleCode, Record<DocumentId, Record<string, unknown>>>;
  throwsReadingDrafts?: boolean;
  visible?: string[];
  holding?: Record<string, string[]>;
  receipts?: ProvenanceReceipt[];
  rows?: ReturnType<typeof runRow>[];
  localization?: unknown;
};

const requestFor = (world: World): PayloadRequest => {
  const visible = world.visible ?? ["doc-1", "doc-2"];
  const payload = {
    collections: {},
    logger: { warn: vi.fn() },
    config: {
      localization:
        world.localization === undefined
          ? { defaultLocale: "en", locales: ["en", "de"] }
          : world.localization,
      collections: [
        {
          slug: "posts",
          fields: [{ name: "title", type: "text" }],
        },
      ],
      blocks: [],
    },
    find: vi.fn(
      async ({
        locale,
        select,
        draft,
        where,
        disableErrors,
      }: {
        locale?: string;
        select?: unknown;
        draft?: boolean;
        where?: { id?: { in?: string[] } };
        disableErrors?: boolean;
      }) => {
        if (select && locale === undefined) return { docs: visible.map((id) => ({ id })) };
        if (world.drafts && draft === true && disableErrors === true) {
          if (world.throwsReadingDrafts) throw new Error("the read failed");
          const asked = where?.id?.in ?? [];
          const read = world.drafts[locale ?? ""] ?? {};
          return {
            docs: asked.flatMap((id) => (read[id] ? [{ id, ...read[id] }] : [])),
          };
        }
        return { docs: (world.holding?.[locale ?? ""] ?? []).map((id) => ({ id })) };
      }
    ),
  };
  return {
    payload,
    user: null,
    routeParams: { collection_slug: "posts" },
    searchParams: new URLSearchParams(
      `${world.ids === undefined ? "ids=doc-1,doc-2" : world.ids}${world.asksForUnmatched ? "&unmatched=1" : ""}`
    ),
  } as unknown as PayloadRequest;
};

const handlerFor = (world: World, keepsRecords = true) =>
  new GetListStateHandler(
    {
      availableCollections: new Set(["posts"] as CollectionSlug[]),
      holdsText: () => true,
      failedWindowMs: 60_000,
      schemaMap: new Map([["posts" as CollectionSlug, schema]]),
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
  const request = requestFor(world);
  const response = await handlerFor(world, keepsRecords).handle(request);
  const body = (await response.json()) as { data: ListTranslationState; message?: string };
  return {
    status: response.status,
    body: body.data,
    message: body.message,
    finds: (request.payload.find as ReturnType<typeof vi.fn>).mock.calls.map(
      ([args]) => args as Record<string, unknown>
    ),
  };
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

  it("answers about every locale but the project default, wherever it stands in the list", async () => {
    const { body } = await answer({
      localization: { defaultLocale: "de", locales: ["en", "de", "fr"] },
    });

    expect(body.docs[0]?.locales.map((one) => one.locale)).toStrictEqual(["en", "fr"]);
  });

  it("refuses a collection it does not manage, and a host with no localization", async () => {
    const unmanaged = new GetListStateHandler(
      {
        availableCollections: new Set(),
        holdsText: () => true,
        failedWindowMs: 0,
        schemaMap: new Map(),
      },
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

const unmatchedOf = (body: ListTranslationState, id: string, locale: string) => {
  const found = body.docs
    .find((doc) => doc.id === id)
    ?.locales.find((one) => one.locale === locale);
  return found && "unmatchedListCount" in found ? found.unmatchedListCount : undefined;
};

const unmatchedReads = (finds: Record<string, unknown>[]) => {
  return finds.filter(
    (args) => args.disableErrors === true && args.where !== undefined && args.select === undefined
  );
};

const sourceAndTarget = (target: Record<string, unknown>[], draftOnlyTarget = false) => ({
  asksForUnmatched: true,
  ids: "ids=doc-1",
  holding: { de: ["doc-1"] },
  drafts: {
    en: { "doc-1": { title: "Doc", sections: SOURCE_SECTIONS } },
    de: { "doc-1": { title: draftOnlyTarget ? "Entwurf" : "Titel", sections: target } },
  },
});

describe("how many lists a document holds that don't match the original", () => {
  it("counts a list the target holds with no link to the original", async () => {
    const { body } = await answer(sourceAndTarget(UNLINKED));

    expect(unmatchedOf(body, "doc-1", "de")).toBe(1);
  });

  it("counts zero for a document whose lists are all linked", async () => {
    const { body } = await answer(sourceAndTarget(LINKED));

    expect(unmatchedOf(body, "doc-1", "de")).toBe(0);
  });

  it("gives no number when the count was not asked for", async () => {
    const { body } = await answer({ ...sourceAndTarget(UNLINKED), asksForUnmatched: false });

    expect(body.docs[0]?.locales.every((one) => !("unmatchedListCount" in one))).toBe(true);
  });

  it("gives no number for a locale that holds nothing, and says it is empty", async () => {
    const { body } = await answer({ ...sourceAndTarget(UNLINKED), holding: { de: [] } });

    const de = body.docs[0]?.locales.find((one) => one.locale === "de");
    expect(de?.content).toEqual({ kind: "empty" });
    expect(de && "unmatchedListCount" in de).toBe(false);
  });

  it("counts what the latest version holds, and reads it as the caller", async () => {
    const { body, finds } = await answer(sourceAndTarget(UNLINKED, true));

    expect(unmatchedOf(body, "doc-1", "de")).toBe(1);
    const reads = unmatchedReads(finds);
    expect([...reads.map((args) => args.locale)].sort()).toEqual(["de", "en"]);
    expect(reads.every((args) => args.fallbackLocale === false)).toBe(true);
    expect(reads.every((args) => args.disableErrors === true)).toBe(true);
  });

  it("reads only the documents the caller may see", async () => {
    const { body, finds } = await answer({
      ...sourceAndTarget(UNLINKED),
      ids: "ids=doc-1,doc-2",
      visible: ["doc-1"],
    });

    expect(body.docs.map((doc) => doc.id)).toEqual(["doc-1"]);
    const counted = unmatchedReads(finds);
    expect(counted).toHaveLength(2);
    expect(counted.map((args) => (args.where as { id: { in: string[] } }).id.in)).toEqual([
      ["doc-1"],
      ["doc-1"],
    ]);
  });

  it("drops only the number when the count throws, keeping the rows", async () => {
    const { status, body } = await answer({
      ...sourceAndTarget(UNLINKED),
      throwsReadingDrafts: true,
    });

    expect(status).toBe(200);
    const de = body.docs[0]?.locales.find((one) => one.locale === "de");
    expect(de?.content.kind).toBe("filled");
    expect(de && "unmatchedListCount" in de).toBe(false);
  });

  it("asks one read for the source and one for each target that holds content, whatever the number of documents", async () => {
    const { finds } = await answer({
      ...sourceAndTarget(UNLINKED),
      ids: "ids=doc-1,doc-2",
      visible: ["doc-1", "doc-2"],
      localization: { defaultLocale: "en", locales: ["en", "de", "fr"] },
    });

    expect(unmatchedReads(finds)).toHaveLength(2);
  });
});
