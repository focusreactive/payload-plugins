import { describe, it, expect } from "vitest";

import { TRANSLATE } from "../../../modules/plugin-config/rights.js";

import { createGetCollectionStatusRoute } from "../route.js";
import { storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";

describe("createGetCollectionStatusRoute (contract)", () => {
  it("is GET /collection/:collection_slug, asked against translate", () => {
    const route = createGetCollectionStatusRoute(
      { availableCollections: new Set(), failedWindowMs: 3 },
      () => storeDouble()
    );

    expect(route).toMatchObject({
      method: "get",
      path: "/collection/:collection_slug",
      right: TRANSLATE,
    });
  });
});
