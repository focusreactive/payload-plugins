import { describe, it, expect, vi } from "vitest";
import type { CollectionSlug, Field, Payload, PayloadRequest } from "payload";

import { DEFAULT_FIELD_TEXT_LIMIT, resolveSettings } from "../../../settings.js";
import type { TranslationProvider } from "../../../core/domain/translation-providers/index.js";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap.js";
import { storeDouble } from "../../modules/runs/__tests__/fixtures/runRecordStore.js";

import { createTranslationRoutes } from "../createTranslationRoutes.js";
import {
  createDismissStalenessRoute,
  createGetDocumentStalenessRoute,
} from "../staleness/route.js";
import { createFieldRoute } from "../translate-field/route.js";
import { translationLanguages } from "../_lib/index.js";
import { checksGranted, served } from "./served.js";

const MCP_KEYS = "mcp-api-keys";
const USERS = "users";

const pagesFields: Field[] = [{ name: "title", type: "text", localized: true }];

function setup() {
  const payload = {
    config: {
      collections: [
        { slug: "pages", fields: pagesFields },
        { slug: MCP_KEYS, fields: [{ name: "apiKey", type: "text" }] },
        { slug: USERS, fields: [{ name: "email", type: "email" }] },
      ],
      localization: { defaultLocale: "en", locales: ["en", "de"] },
    },
    find: vi.fn(),
    findByID: vi.fn(),
    update: vi.fn(),
    logger: { error: vi.fn(), warn: vi.fn() },
  };
  const taskRunnerFactory = {
    create: vi.fn(),
    capabilities: { stop: true, run: true },
    report: vi.fn(),
  };
  const runRecordStoreFactory = vi.fn(() => storeDouble());
  const stalenessFactory = vi.fn();
  const translationProvider: TranslationProvider = { translate: vi.fn() };
  const availableCollections = new Set<CollectionSlug>(["pages" as CollectionSlug]);
  const schemaMap = new Map([["pages", pagesFields]]) as CollectionSchemaMap;

  const endpoints = served([
    ...createTranslationRoutes({
      taskRunnerFactory,
      runRecordStoreFactory,
      managed: { collections: availableCollections, globals: new Set<string>() },
      schemaMap,
      state: { fingerprintOf: () => null },
      canHoldText: () => true,
      holdsText: () => true,
      checks: checksGranted,
      settings: resolveSettings({}),
    }),
    ...createGetDocumentStalenessRoute({
      managed: { collections: availableCollections, globals: new Set<string>() },
      stalenessFactory,
    }),
    ...createDismissStalenessRoute({
      managed: { collections: availableCollections, globals: new Set<string>() },
      stalenessFactory,
    }),
    ...createFieldRoute({
      managed: { collections: availableCollections, globals: new Set<string>() },
      schemaMap,
      translationProvider,
      walk: translationLanguages(),
      fieldTextLimit: DEFAULT_FIELD_TEXT_LIMIT,
    }),
  ]);

  const call = (method: string, path: string, req: Partial<PayloadRequest>) => {
    const endpoint = endpoints.find((e) => e.method === method && e.path === `/translator${path}`);
    if (!endpoint) throw new Error(`no endpoint ${method} ${path}`);
    return endpoint.handler({
      payload: payload as unknown as Payload,
      user: { id: 1, collection: USERS },
      ...req,
    } as PayloadRequest);
  };

  return {
    payload,
    taskRunnerFactory,
    runRecordStoreFactory,
    stalenessFactory,
    translationProvider,
    call,
  };
}

type Setup = ReturnType<typeof setup>;
type Attempt = (call: Setup["call"], slug: string, field: string) => ReturnType<Setup["call"]>;

const body = (value: Record<string, unknown>) => ({
  headers: new Headers({ "content-type": "application/json" }),
  json: async () => value,
});

const attempts: Record<string, Attempt> = {
  enqueue: (call, slug) =>
    call(
      "post",
      "/enqueue",
      body({ collection_slug: slug, collection_id: ["1"], target_lng: "de" })
    ),
  "enqueue-list with select_all": (call, slug) =>
    call(
      "post",
      "/enqueue-list",
      body({ collection_slug: slug, collection_id: ["1"], select_all: true, target_lng: "de" })
    ),
  run: (call, slug) =>
    call("post", "/run/:collection_slug/:collection_id", {
      routeParams: { collection_slug: slug, collection_id: "1" },
    }),
  cancel: (call, slug) =>
    call("delete", "/cancel", body({ collection_slug: slug, select_all: true })),
  "document state": (call, slug) =>
    call("get", "/document-state/:collection_slug/:collection_id", {
      routeParams: { collection_slug: slug, collection_id: "1" },
    }),
  "list state": (call, slug) =>
    call("get", "/list-state/:collection_slug", {
      routeParams: { collection_slug: slug },
      searchParams: new URLSearchParams("ids=1"),
    }),
  "view documents": (call, slug) =>
    call("post", "/view-documents/:collection_slug", {
      ...body({ locale: "en" }),
      routeParams: { collection_slug: slug },
    }),
  "document status": (call, slug) =>
    call("get", "/document/:collection_slug/:collection_id", {
      routeParams: { collection_slug: slug, collection_id: "1" },
    }),
  "collection status": (call, slug) =>
    call("get", "/collection/:collection_slug", { routeParams: { collection_slug: slug } }),
  staleness: (call, slug) =>
    call("get", "/stale/:collection_slug/:collection_id", {
      routeParams: { collection_slug: slug, collection_id: "1" },
    }),
  "staleness dismiss": (call, slug) =>
    call(
      "post",
      "/stale/dismiss",
      body({ collection_slug: slug, collection_id: "1", target_lng: "de" })
    ),
  field: (call, slug, field) =>
    call(
      "post",
      "/field",
      body({
        collection_slug: slug,
        field_path: field,
        doc_id: "1",
        source_lng: "en",
        target_lng: "de",
      })
    ),
};

describe.each([
  { slug: MCP_KEYS, field: "apiKey" },
  { slug: USERS, field: "email" },
])("a signed-in caller asking for $field of $slug", ({ slug, field }) => {
  it.each(Object.entries(attempts))("is refused by %s and nothing is read", async (_, attempt) => {
    const built = setup();
    const { payload, call } = built;

    const res = await attempt(call, slug, field);

    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect(payload.find).not.toHaveBeenCalled();
    expect(payload.findByID).not.toHaveBeenCalled();
    expect(payload.update).not.toHaveBeenCalled();
    expect(built.taskRunnerFactory.create).not.toHaveBeenCalled();
    expect(built.runRecordStoreFactory).not.toHaveBeenCalled();
    expect(built.stalenessFactory).not.toHaveBeenCalled();
    expect(built.translationProvider.translate).not.toHaveBeenCalled();
  });
});
