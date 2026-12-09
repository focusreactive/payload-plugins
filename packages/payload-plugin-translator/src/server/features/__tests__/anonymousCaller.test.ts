import { describe, it, expect, vi } from "vitest";
import type { CollectionSlug, Endpoint, Field, PayloadRequest } from "payload";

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

const pages = "pages" as CollectionSlug;

const buildEndpoints = () => {
  const taskRunnerFactory = {
    create: vi.fn(),
    capabilities: { stop: true, run: true },
    report: vi.fn(),
  };
  const runRecordStoreFactory = vi.fn(() => storeDouble());
  const stalenessFactory = vi.fn();
  const translationProvider: TranslationProvider = { translate: vi.fn() };
  const access = {
    translate: () => true,
    translateInBulk: () => true,
    publish: () => true,
    manageJobs: () => true,
  };
  const availableCollections = new Set([pages]);
  const schemaMap = new Map([
    [pages, [{ name: "title", type: "text", localized: true }] as Field[]],
  ]) as CollectionSchemaMap;

  const endpoints: Endpoint[] = [
    ...createTranslationRoutes({
      taskRunnerFactory,
      runRecordStoreFactory,
      collectionConfig: { availableCollections },
      schemaMap,
      state: { fingerprintOf: () => null },
      canHoldText: () => true,
      holdsText: () => true,
      access,
      settings: resolveSettings({}),
    }),
    createGetDocumentStalenessRoute({ availableCollections, stalenessFactory }, access),
    createDismissStalenessRoute({ availableCollections, stalenessFactory }, access),
    createFieldRoute({
      access,
      schemaMap,
      translationProvider,
      walk: translationLanguages(),
      fieldTextLimit: DEFAULT_FIELD_TEXT_LIMIT,
    }),
  ];
  return {
    endpoints,
    taskRunnerFactory,
    runRecordStoreFactory,
    stalenessFactory,
    translationProvider,
  };
};

const anonymousRequest = () => {
  const payloadReads: PropertyKey[] = [];
  const payload = new Proxy(
    {},
    {
      get: (_, key) => {
        payloadReads.push(key);
        return vi.fn();
      },
    }
  );
  const json = vi.fn().mockResolvedValue({
    source_lng: "en",
    target_lng: "de",
    collection_slug: pages,
    collection_id: "1",
    doc_id: "1",
    field_path: "title",
  });
  const req = {
    headers: new Headers(),
    user: null,
    payload,
    json,
    routeParams: { collection_slug: pages, collection_id: "1" },
  } as unknown as PayloadRequest;
  return { req, json, payloadReads };
};

const routeNames = buildEndpoints().endpoints.map(({ method, path }) => `${method} ${path}`);

describe("every translator endpoint refuses a caller with no session", () => {
  it("builds every endpoint", () => {
    expect(routeNames).toHaveLength(12);
  });

  it.each(routeNames.map((name, index) => [name, index] as const))(
    "%s answers 401 with every capability granted, without reaching the handler or payload",
    async (_, index) => {
      const built = buildEndpoints();
      const { req, json, payloadReads } = anonymousRequest();

      const response = await built.endpoints[index].handler(req);

      expect(response.status).toBe(401);
      expect(json).not.toHaveBeenCalled();
      expect(payloadReads).toEqual([]);
      expect(built.taskRunnerFactory.create).not.toHaveBeenCalled();
      expect(built.runRecordStoreFactory).not.toHaveBeenCalled();
      expect(built.stalenessFactory).not.toHaveBeenCalled();
      expect(built.translationProvider.translate).not.toHaveBeenCalled();
    }
  );
});
