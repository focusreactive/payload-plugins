import { describe, it, expect, vi } from "vitest";
import type { PayloadRequest } from "payload";

import { resolveSettings } from "../../../settings.js";
import { createTranslationRoutes, type TranslationRoutesDeps } from "../createTranslationRoutes.js";
import { checksGranted } from "./served.js";
import { storeDouble } from "../../modules/runs/__tests__/fixtures/runRecordStore.js";

const deps = (): TranslationRoutesDeps => ({
  taskRunnerFactory: {
    create: vi.fn(),
    capabilities: { stop: true, run: true, retry: true },
    report: vi.fn(),
  },
  runRecordStoreFactory: () => storeDouble(),
  managed: { collections: new Set<string>(), globals: new Set<string>() },
  schemaMap: new Map(),
  state: { fingerprintOf: () => null },
  canHoldText: () => false,
  holdsText: () => false,
  checks: checksGranted,
  settings: resolveSettings({}),
});

const collectionStatusOf = async (retry: boolean) => {
  const routes = createTranslationRoutes({
    ...deps(),
    taskRunnerFactory: {
      create: vi.fn(),
      capabilities: { stop: true, run: true, retry },
      report: vi.fn(),
    },
    managed: { collections: new Set(["posts"]), globals: new Set<string>() },
  });
  const status = routes.find((route) => route.path === "/collection/:collection_slug");
  if (!status) throw new Error("no collection status route");
  const req = { payload: {}, user: { id: "u1" }, routeParams: { collection_slug: "posts" } };
  const response = await status.handler(req as unknown as PayloadRequest);
  return (await response.json()).data;
};

describe("createTranslationRoutes (bundle contract)", () => {
  it("counts what a retry would take on the collection status read only when the runner can retry", async () => {
    expect(await collectionStatusOf(false)).not.toHaveProperty("retry");
    expect(await collectionStatusOf(true)).toHaveProperty("retry", { documents: 0 });
  });

  it("registers every endpoint with the expected method + path", () => {
    const routes = createTranslationRoutes(deps());

    expect(routes.map((r) => `${r.method} ${r.path}`)).toEqual([
      "post /enqueue",
      "post /enqueue-list",
      "post /run/:collection_slug/:collection_id",
      "post /retry/:collection_slug/:collection_id",
      "post /retry/:collection_slug",
      "delete /cancel",
      "get /document/:collection_slug/:collection_id",
      "get /document-state/:collection_slug/:collection_id",
      "get /collection/:collection_slug",
      "get /list-state/:collection_slug",
      "post /view-documents/:collection_slug",
    ]);
  });

  it("registers no retry route when the runner cannot retry", () => {
    const routes = createTranslationRoutes({
      ...deps(),
      taskRunnerFactory: {
        create: vi.fn(),
        capabilities: { stop: true, run: true },
        report: vi.fn(),
      },
    });

    expect(routes.map((r) => r.path).filter((path) => path.includes("retry"))).toEqual([]);
  });

  it("adds the global's routes beside each collection route when a global is listed", () => {
    const routes = createTranslationRoutes({
      ...deps(),
      managed: { collections: new Set<string>(), globals: new Set(["header"]) },
    });

    expect(routes.map((r) => `${r.method} ${r.path}`)).toEqual([
      "post /enqueue",
      "post /global/:global_slug/enqueue",
      "post /enqueue-list",
      "post /run/:collection_slug/:collection_id",
      "post /global/:global_slug/run",
      "post /retry/:collection_slug/:collection_id",
      "post /global/:global_slug/retry",
      "post /retry/:collection_slug",
      "delete /cancel",
      "delete /global/:global_slug/cancel",
      "get /document/:collection_slug/:collection_id",
      "get /global/:global_slug/document",
      "get /document-state/:collection_slug/:collection_id",
      "get /global/:global_slug/document-state",
      "get /collection/:collection_slug",
      "get /list-state/:collection_slug",
      "post /view-documents/:collection_slug",
    ]);
  });

  it("follows the runner's capabilities for the global run, retry and cancel routes, as for the collection ones", () => {
    const routes = createTranslationRoutes({
      ...deps(),
      taskRunnerFactory: {
        create: vi.fn(),
        capabilities: { stop: false, run: false, retry: false },
        report: vi.fn(),
      },
      managed: { collections: new Set<string>(), globals: new Set(["header"]) },
    });

    const paths = routes.map((r) => r.path);
    expect(paths).not.toContain("/global/:global_slug/run");
    expect(paths).not.toContain("/global/:global_slug/cancel");
    expect(paths).not.toContain("/global/:global_slug/retry");
    expect(paths).toContain("/global/:global_slug/enqueue");
  });
});
