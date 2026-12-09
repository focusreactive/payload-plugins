import { describe, it, expect, vi } from "vitest";

import { resolveSettings } from "../../../settings.js";
import { createTranslationRoutes, type TranslationRoutesDeps } from "../createTranslationRoutes.js";
import { checksGranted } from "./served.js";
import { storeDouble } from "../../modules/runs/__tests__/fixtures/runRecordStore.js";

const deps = (): TranslationRoutesDeps => ({
  taskRunnerFactory: { create: vi.fn(), capabilities: { stop: true, run: true }, report: vi.fn() },
  runRecordStoreFactory: () => storeDouble(),
  collectionConfig: { availableCollections: new Set() },
  schemaMap: new Map(),
  state: { fingerprintOf: () => null },
  canHoldText: () => false,
  holdsText: () => false,
  checks: checksGranted,
  settings: resolveSettings({}),
});

describe("createTranslationRoutes (bundle contract)", () => {
  it("registers every endpoint with the expected method + path", () => {
    const routes = createTranslationRoutes(deps());

    expect(routes.map((r) => `${r.method} ${r.path}`)).toEqual([
      "post /enqueue",
      "post /enqueue-list",
      "post /run/:collection_slug/:collection_id",
      "delete /cancel",
      "get /document/:collection_slug/:collection_id",
      "get /document-state/:collection_slug/:collection_id",
      "get /collection/:collection_slug",
      "get /list-state/:collection_slug",
      "post /view-documents/:collection_slug",
    ]);
  });
});
