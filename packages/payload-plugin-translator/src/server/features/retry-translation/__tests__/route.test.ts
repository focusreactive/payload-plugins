import { describe, expect, it, vi } from "vitest";
import type { CollectionSlug } from "payload";

import { TRANSLATE, TRANSLATE_IN_BULK } from "../../../modules/plugin-config/rights.js";
import { storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import { createRetryRoute } from "../route.js";

const routes = (globals: string[]) => {
  return createRetryRoute(
    {
      managed: { collections: new Set<CollectionSlug>(), globals: new Set(globals) },
      mayManageJobs: async () => true,
      failedWindowMs: 1,
      maxDocumentsPerRequest: 1,
    },
    { create: vi.fn(), capabilities: { retry: true }, report: vi.fn() },
    () => storeDouble()
  );
};

describe("createRetryRoute (contract)", () => {
  it("is POST at the document's address asked against translate, and POST at the collection's asked against translate in bulk", () => {
    expect(routes([])).toMatchObject([
      { method: "post", path: "/retry/:collection_slug/:collection_id", right: TRANSLATE },
      { method: "post", path: "/retry/:collection_slug", right: TRANSLATE_IN_BULK },
    ]);
  });

  it("adds the global's route beside the document's when a global is listed", () => {
    expect(routes(["header"]).map((route) => route.path)).toEqual([
      "/retry/:collection_slug/:collection_id",
      "/global/:global_slug/retry",
      "/retry/:collection_slug",
    ]);
  });
});
