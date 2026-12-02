import { describe, it, expect, vi } from "vitest";
import type { CollectionSlug, Endpoint, Field, PayloadRequest } from "payload";

import { resolveSettings } from "../../../settings.js";
import { AnyAccessGuard } from "../../shared/index.js";
import type { TranslationProvider } from "../../../core/domain/translation-providers/index.js";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap.js";

import { createTranslationRoutes } from "../createTranslationRoutes.js";
import { createFieldRoute } from "../translate-field/index.js";

const pages = "pages" as CollectionSlug;

const buildEndpoints = () => {
  const taskRunnerFactory = { create: vi.fn() };
  const provenanceServiceFactory = vi.fn();
  const translationProvider: TranslationProvider = { translate: vi.fn() };
  const access = new AnyAccessGuard();
  const endpoints: Endpoint[] = [
    ...createTranslationRoutes({
      taskRunnerFactory,
      provenanceServiceFactory,
      access,
      collectionConfig: { availableCollections: new Set([pages]) },
      settings: resolveSettings({}),
    }),
    createFieldRoute({
      schemaMap: new Map([
        [pages, [{ name: "title", type: "text", localized: true }] as Field[]],
      ]) as CollectionSchemaMap,
      translationProvider,
      inlineMarks: false,
      access,
    }),
  ];
  return { endpoints, taskRunnerFactory, provenanceServiceFactory, translationProvider };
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
    ids: ["1"],
  });
  const req = {
    user: null,
    payload,
    json,
    routeParams: { id: "1", collection_slug: pages, collection_id: "1" },
  } as unknown as PayloadRequest;
  return { req, json, payloadReads };
};

const routeNames = buildEndpoints().endpoints.map(({ method, path }) => `${method} ${path}`);

describe("every translator endpoint refuses a caller with no session", () => {
  it("builds all nine endpoints", () => {
    expect(routeNames).toHaveLength(9);
  });

  it.each(routeNames.map((name, index) => [name, index] as const))(
    "%s answers 401 under AnyAccessGuard without reaching the handler or payload",
    async (_, index) => {
      const { endpoints, taskRunnerFactory, provenanceServiceFactory, translationProvider } =
        buildEndpoints();
      const { req, json, payloadReads } = anonymousRequest();

      const response = await endpoints[index].handler(req);

      expect(response.status).toBe(401);
      expect(json).not.toHaveBeenCalled();
      expect(payloadReads).toEqual([]);
      expect(taskRunnerFactory.create).not.toHaveBeenCalled();
      expect(provenanceServiceFactory).not.toHaveBeenCalled();
      expect(translationProvider.translate).not.toHaveBeenCalled();
    }
  );
});
