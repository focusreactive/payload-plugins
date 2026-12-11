import { describe, it, expect } from "vitest";

import { TRANSLATE } from "../../../modules/plugin-config/rights.js";

import { createGetDocumentStatusRoute } from "../route.js";
import { storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";

describe("createGetDocumentStatusRoute (contract)", () => {
  it("is GET /document/:collection_slug/:collection_id, asked against translate", () => {
    const [route] = createGetDocumentStatusRoute(
      { managed: { collections: new Set(), globals: new Set<string>() } },
      () => storeDouble()
    );

    expect(route).toMatchObject({
      method: "get",
      path: "/document/:collection_slug/:collection_id",
      right: TRANSLATE,
    });
  });
});
