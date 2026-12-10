import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CollectionSlug, Field, PayloadRequest } from "payload";

import { storedKeyOf } from "../../../../core/domain/document-address/index.js";
import type { TranslationProvider } from "../../../../core/domain/translation-providers/index.js";
import {
  nothingSent,
  pipelineResult,
} from "../../../../core/translation-pipeline/__tests__/fixtures/pipelineResult.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import { evaluatorsDouble } from "../../../shared/access/__tests__/fixtures/evaluatorsDouble.js";
import { translationLanguages } from "../../_lib/index.js";
import { TranslateFieldHandler } from "../handler.js";
import type { FieldTranslationConfig } from "../model.js";

vi.mock("payload", async (importOriginal) => ({
  ...(await importOriginal<typeof import("payload")>()),
  docAccessOperation: vi.fn(),
  docAccessOperationGlobal: vi.fn(),
  createLocalReq: vi.fn(),
}));

vi.mock("../../../../core/translation-pipeline/index.js", async () => {
  const fixture =
    await import("../../../../core/translation-pipeline/__tests__/fixtures/pipelineResult.js");
  return { translateContent: vi.fn().mockResolvedValue(fixture.nothingSent) };
});

const payloadModule = await import("payload");
const collectionEvaluator = payloadModule.docAccessOperation as unknown as ReturnType<typeof vi.fn>;
const globalEvaluator = payloadModule.docAccessOperationGlobal as unknown as ReturnType<
  typeof vi.fn
>;
const localReq = payloadModule.createLocalReq as unknown as ReturnType<typeof vi.fn>;

const translateContent = async () =>
  (await import("../../../../core/translation-pipeline/index.js"))
    .translateContent as unknown as ReturnType<typeof vi.fn>;

const field = (config: Record<string, unknown>): Field => config as unknown as Field;

const GLOBAL_FIELDS = [
  field({ name: "announcement", type: "text", localized: true }),
  field({ name: "motto", type: "text", storedOnce: true }),
  field({
    name: "secret",
    type: "text",
    localized: true,
    custom: { translateKit: { exclude: true } },
  }),
  field({
    name: "nav",
    type: "array",
    localized: true,
    fields: [field({ name: "label", type: "text", localized: true })],
  }),
  field({
    name: "links",
    type: "array",
    fields: [field({ name: "label", type: "text", localized: true })],
  }),
];

const COLLECTION_FIELDS = [field({ name: "title", type: "text", localized: true })];

const schemaMap = new Map([
  ["header" as CollectionSlug, COLLECTION_FIELDS],
  [storedKeyOf({ kind: "global", global: "header" }).slug as CollectionSlug, GLOBAL_FIELDS],
]) as CollectionSchemaMap;

const USER = { id: "anna", collection: "users" };

type Content = Record<string, Record<string, unknown> | null>;

type World = {
  global: Content;
  collection: Content;
  listed?: string[];
  registeredGlobals?: string[];
};

const worldOf = (world: World) => {
  const findGlobal = vi.fn(async ({ locale }: { locale: string }) => world.global[locale] ?? null);
  const findByID = vi.fn(
    async ({ locale }: { locale: string }) => world.collection[locale] ?? null
  );
  const payload = {
    config: { localization: { defaultLocale: "en", locales: ["en", "de"] } },
    collections: { header: { config: { slug: "header" } } },
    globals: { config: (world.registeredGlobals ?? ["header"]).map((slug) => ({ slug })) },
    logger: { warn: vi.fn(), error: vi.fn() },
    findGlobal,
    findByID,
  };
  const handler = new TranslateFieldHandler({
    managed: {
      collections: new Set(["header"]),
      globals: new Set(world.listed ?? ["header"]),
    },
    schemaMap,
    translationProvider: { translate: vi.fn() } as TranslationProvider,
    walk: translationLanguages(),
    fieldTextLimit: 100,
  } satisfies FieldTranslationConfig);
  return { handler, payload, findGlobal, findByID };
};

type Built = ReturnType<typeof worldOf>;

const bodyOf = (overrides: Record<string, unknown> = {}) => {
  return { field_path: "announcement", target_lng: "de", ...overrides };
};

const globalRequest = (
  built: Built,
  {
    slug = "header",
    body = bodyOf(),
    user = USER as unknown,
  }: {
    slug?: string;
    body?: unknown;
    user?: unknown;
  } = {}
) => {
  const json = vi.fn(async () => body);
  const req = {
    json,
    user,
    payload: built.payload,
    routeParams: { global_slug: slug },
  } as unknown as PayloadRequest;
  return { req, json };
};

const collectionRequest = (built: Built, body: Record<string, unknown> = {}) => {
  return {
    json: async () => ({
      ...bodyOf({ field_path: "title" }),
      collection_slug: "header",
      doc_id: "1",
      ...body,
    }),
    user: USER,
    payload: built.payload,
  } as unknown as PayloadRequest;
};

const allow = (answers: Parameters<typeof evaluatorsDouble>[0]) => {
  const double = evaluatorsDouble(answers);
  collectionEvaluator.mockImplementation(double.collection);
  globalEvaluator.mockImplementation(double.global);
  localReq.mockImplementation(async () => ({ context: {} }));
  return double;
};

const BOTH = {
  collections: { header: { read: true, update: true } },
  globals: { header: { read: true, update: true } },
};

const SAVED_GLOBAL: Content = {
  en: { id: 1, announcement: "Hello", motto: "Always", secret: "Shh" },
  de: { id: 1, announcement: null },
};

beforeEach(async () => {
  vi.clearAllMocks();
  (await translateContent()).mockResolvedValue(pipelineResult({ announcement: "Hallo" }));
  allow(BOTH);
});

describe("an unlisted global answers 404 before anything is read", () => {
  it("a global the plugin does not list", async () => {
    const built = worldOf({ global: SAVED_GLOBAL, collection: {}, listed: [] });
    const { req, json } = globalRequest(built);

    const response = await built.handler.handleGlobal(req);

    expect(response.status).toBe(404);
    expect(json, "the body is not read").not.toHaveBeenCalled();
    expect(built.findGlobal).not.toHaveBeenCalled();
    expect(built.findByID).not.toHaveBeenCalled();
    expect(globalEvaluator).not.toHaveBeenCalled();
  });

  it("a listed global that Payload does not register", async () => {
    const built = worldOf({ global: SAVED_GLOBAL, collection: {}, registeredGlobals: [] });
    const { req, json } = globalRequest(built);

    const response = await built.handler.handleGlobal(req);

    expect(response.status).toBe(404);
    expect(json).not.toHaveBeenCalled();
    expect(built.findGlobal).not.toHaveBeenCalled();
  });

  it("an unmanaged collection keeps its 400 on the collection route", async () => {
    const built = worldOf({ global: {}, collection: {} });
    const unmanaged = new TranslateFieldHandler({
      managed: { collections: new Set(), globals: new Set() },
      schemaMap: new Map(),
      translationProvider: { translate: vi.fn() },
      walk: translationLanguages(),
      fieldTextLimit: 100,
    });

    const response = await unmanaged.handle(collectionRequest(built));

    expect(response.status).toBe(400);
    expect(built.findByID).not.toHaveBeenCalled();
  });
});

describe("the body names the field, not the document", () => {
  it.each([
    ["a collection slug", { collection_slug: "header" }],
    ["a document id", { doc_id: "1" }],
  ])("refuses a body carrying %s with 400", async (_, extra) => {
    const built = worldOf({ global: SAVED_GLOBAL, collection: {} });
    const { req } = globalRequest(built, { body: bodyOf(extra) });

    const response = await built.handler.handleGlobal(req);

    expect(response.status).toBe(400);
    expect(built.findGlobal).not.toHaveBeenCalled();
  });
});

describe("a global and a collection of one slug stay apart", () => {
  const BOTH_READ = {
    global: SAVED_GLOBAL,
    collection: { en: { id: "1", title: "Collection title" }, de: { id: "1" } },
  };

  it("the global route reads only the global and its own fields", async () => {
    const built = worldOf(BOTH_READ);
    const { req } = globalRequest(built);

    const response = await built.handler.handleGlobal(req);

    expect((await response.json()).data).toEqual({ status: "translated", value: "Hallo" });
    expect(built.findGlobal).toHaveBeenCalled();
    expect(built.findByID, "the collection `header` is never read").not.toHaveBeenCalled();
    expect(await translateContent()).toHaveBeenCalledWith(
      expect.objectContaining({
        schema: [{ name: "announcement", type: "text", localized: true }],
        sourceData: { announcement: "Hello" },
        document: { kind: "global", global: "header" },
      })
    );
  });

  it("the collection route reads only the collection and its own fields", async () => {
    const built = worldOf(BOTH_READ);
    (await translateContent()).mockResolvedValue(pipelineResult({ title: "Titel" }));

    const response = await built.handler.handle(collectionRequest(built));

    expect((await response.json()).data).toEqual({ status: "translated", value: "Titel" });
    expect(built.findByID).toHaveBeenCalled();
    expect(built.findGlobal, "the global `header` is never read").not.toHaveBeenCalled();
    expect(await translateContent()).toHaveBeenCalledWith(
      expect.objectContaining({
        schema: [{ name: "title", type: "text", localized: true }],
        sourceData: { title: "Collection title" },
      })
    );
  });

  it("answers that a global is not available, naming it a global", async () => {
    const built = worldOf({ global: SAVED_GLOBAL, collection: {} });
    const bare = new TranslateFieldHandler({
      managed: { collections: new Set(), globals: new Set(["header"]) },
      schemaMap: new Map(),
      translationProvider: { translate: vi.fn() },
      walk: translationLanguages(),
      fieldTextLimit: 100,
    });
    const { req } = globalRequest(built);

    const response = await bare.handleGlobal(req);

    expect(response.status).toBe(400);
    expect((await response.json()).message).toBe(
      'Global "header" is not available for translation'
    );
  });

  it("says global when the path is not in the global", async () => {
    const built = worldOf(BOTH_READ);
    const { req } = globalRequest(built, { body: bodyOf({ field_path: "ghost" }) });

    const response = await built.handler.handleGlobal(req);

    expect(response.status).toBe(400);
    expect((await response.json()).message).toBe(
      'Field path "ghost" was not found in global "header"'
    );
  });
});

describe("the access rule is chosen by the kind of the address", () => {
  it("translates on the global for a user only the global's rule allows, and asks no collection rule", async () => {
    const double = allow({
      collections: { header: {} },
      globals: { header: { read: true, update: true } },
    });
    const built = worldOf({ global: SAVED_GLOBAL, collection: {} });
    const { req } = globalRequest(built);

    const response = await built.handler.handleGlobal(req);

    expect(response.status).toBe(200);
    expect(double.asked.map(({ kind }) => kind)).toEqual(["global"]);
    expect(await translateContent()).toHaveBeenCalled();
  });

  it("refuses 403 on the global a user only the collection rule allows, and translates nothing", async () => {
    allow({
      collections: { header: { read: true, update: true } },
      globals: { header: { read: true } },
    });
    const built = worldOf({ global: SAVED_GLOBAL, collection: {} });
    const { req } = globalRequest(built);

    const response = await built.handler.handleGlobal(req);

    expect(response.status).toBe(403);
    expect(await translateContent()).not.toHaveBeenCalled();
    expect(built.findGlobal, "no content is read before the right is known").not.toHaveBeenCalled();
  });

  it("refuses the collection for a user only the global's rule allows", async () => {
    allow({
      collections: { header: { read: true } },
      globals: { header: { read: true, update: true } },
    });
    const built = worldOf({ global: SAVED_GLOBAL, collection: { en: { id: "1" } } });

    const response = await built.handler.handle(collectionRequest(built));

    expect(response.status).toBe(403);
    expect(await translateContent()).not.toHaveBeenCalled();
  });
});

describe("a caller who may not read the global", () => {
  it("gets 404 when the read answers nothing for them", async () => {
    const built = worldOf({ global: { en: null, de: null }, collection: {} });
    const { req } = globalRequest(built);

    const response = await built.handler.handleGlobal(req);

    expect(response.status).toBe(404);
    expect(await translateContent()).not.toHaveBeenCalled();
  });

  it("reads as the caller, so the global's read rule decides", async () => {
    const built = worldOf({ global: SAVED_GLOBAL, collection: {} });
    const { req } = globalRequest(built);

    await built.handler.handleGlobal(req);

    expect(built.findGlobal).toHaveBeenCalledWith(
      expect.objectContaining({ slug: "header", locale: "en", user: USER, overrideAccess: false })
    );
  });
});

describe("a global that was never saved", () => {
  it("under a read rule that answers true reads as an empty source and writes nothing", async () => {
    (await translateContent()).mockResolvedValue(nothingSent);
    const built = worldOf({ global: { en: {}, de: {} }, collection: {} });
    const { req } = globalRequest(built);

    const response = await built.handler.handleGlobal(req);

    expect(response.status).toBe(200);
    const answer = (await response.json()).data;
    expect(answer).toMatchObject({
      status: "noop",
      notice: { reason: "nothing-translatable" },
    });
    expect(await translateContent()).toHaveBeenCalledWith(
      expect.objectContaining({ sourceData: { announcement: undefined } })
    );
  });

  it("under a read rule that answers a query reads as nothing and answers 404", async () => {
    const built = worldOf({ global: { en: null, de: null }, collection: {} });
    const { req } = globalRequest(built);

    const response = await built.handler.handleGlobal(req);

    expect(response.status).toBe(404);
  });
});

const rowsOf = (de: unknown): World => ({
  collection: {},
  global: {
    en: {
      id: 1,
      nav: [
        { id: "a", label: "Home" },
        { id: "b", label: "About" },
      ],
    },
    de: { id: 1, nav: de },
  },
});

describe("a field inside a row of a global's localized list", () => {
  it("is translated from the source row its link names, after the original's list was edited", async () => {
    (await translateContent()).mockResolvedValue(pipelineResult({ label: "Über uns" }));
    const built = worldOf(rowsOf([{ id: "x", label: "Uber", translatorKitSource: "b" }]));
    const { req } = globalRequest(built, { body: bodyOf({ field_path: "nav.0.label" }) });

    const response = await built.handler.handleGlobal(req);

    expect((await response.json()).data).toEqual({ status: "translated", value: "Über uns" });
    expect(await translateContent()).toHaveBeenCalledWith(
      expect.objectContaining({ sourceData: { label: "About" } })
    );
  });

  it("answers the unpaired notice for a target row with no link", async () => {
    const built = worldOf(rowsOf([{ id: "x", label: "Start" }]));
    const { req } = globalRequest(built, { body: bodyOf({ field_path: "nav.0.label" }) });

    const response = await built.handler.handleGlobal(req);

    expect((await response.json()).data).toMatchObject({
      status: "noop",
      notice: { level: "warning", reason: "unpaired-row" },
    });
    expect(await translateContent()).not.toHaveBeenCalled();
  });

  it("answers the unpaired notice when the locale was never written", async () => {
    const built = worldOf({ ...rowsOf([]), global: { ...rowsOf([]).global, de: null } });
    const { req } = globalRequest(built, { body: bodyOf({ field_path: "nav.0.label" }) });

    const response = await built.handler.handleGlobal(req);

    expect((await response.json()).data).toMatchObject({ notice: { reason: "unpaired-row" } });
  });

  it("needs no pairing in a list shared by every locale", async () => {
    (await translateContent()).mockResolvedValue(pipelineResult({ label: "Zwei" }));
    const built = worldOf({
      collection: {},
      global: {
        en: {
          id: 1,
          links: [
            { id: "a", label: "One" },
            { id: "b", label: "Two" },
          ],
        },
        de: {
          id: 1,
          links: [
            { id: "a", label: null },
            { id: "b", label: null },
          ],
        },
      },
    });
    const { req } = globalRequest(built, { body: bodyOf({ field_path: "links.1.label" }) });

    const response = await built.handler.handleGlobal(req);

    expect((await response.json()).data).toEqual({ status: "translated", value: "Zwei" });
    expect(await translateContent()).toHaveBeenCalledWith(
      expect.objectContaining({ sourceData: { label: "Two" } })
    );
  });
});

describe("the field settings hold on a global", () => {
  it("never sends an excluded field to the provider", async () => {
    const built = worldOf({ global: SAVED_GLOBAL, collection: {} });
    const { req } = globalRequest(built, { body: bodyOf({ field_path: "secret" }) });

    const response = await built.handler.handleGlobal(req);

    expect((await response.json()).data).toMatchObject({
      status: "noop",
      notice: { reason: "excluded" },
    });
    expect(await translateContent()).not.toHaveBeenCalled();
  });

  it("answers stored-once for a field kept once", async () => {
    const built = worldOf({ global: SAVED_GLOBAL, collection: {} });
    const { req } = globalRequest(built, { body: bodyOf({ field_path: "motto" }) });

    const response = await built.handler.handleGlobal(req);

    expect((await response.json()).data).toMatchObject({ notice: { reason: "stored-once" } });
    expect(await translateContent()).not.toHaveBeenCalled();
  });
});
