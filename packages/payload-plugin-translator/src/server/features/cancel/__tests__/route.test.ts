import { describe, it, expect, vi } from "vitest";
import type { CollectionSlug } from "payload";

import { DEFAULT_MAX_DOCUMENTS_PER_REQUEST } from "../../../../settings.js";
import { TRANSLATE } from "../../../modules/plugin-config/rights.js";

import { createCancelRoute } from "../route.js";
import { storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";

const AVAILABLE = {
  managed: { collections: new Set<CollectionSlug>(), globals: new Set<string>() },
  maxDocumentsPerRequest: DEFAULT_MAX_DOCUMENTS_PER_REQUEST,
  mayTranslateInBulk: async () => true,
  mayManageJobs: async () => true,
};

describe("createCancelRoute (contract)", () => {
  it("is DELETE /cancel, asked against translate", () => {
    const [route] = createCancelRoute(
      AVAILABLE,
      { create: vi.fn(), capabilities: { stop: true, run: true }, report: vi.fn() },
      () => storeDouble()
    );

    expect(route).toMatchObject({ method: "delete", path: "/cancel", right: TRANSLATE });
  });
});
