import { describe, it, expect, vi } from "vitest";
import type { CollectionSlug } from "payload";

import { TRANSLATE } from "../../../modules/plugin-config/rights.js";

import { createRunRoute } from "../route.js";
import { storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";

describe("createRunRoute (contract)", () => {
  it("is POST at the document's address, asked against translate", () => {
    const [route] = createRunRoute(
      {
        managed: { collections: new Set<CollectionSlug>(), globals: new Set<string>() },
        mayManageJobs: async () => true,
      },
      { create: vi.fn(), capabilities: { stop: true, run: true }, report: vi.fn() },
      () => storeDouble()
    );

    expect(route).toMatchObject({
      method: "post",
      path: "/run/:collection_slug/:collection_id",
      right: TRANSLATE,
    });
  });
});
