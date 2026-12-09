import { describe, it, expect, vi } from "vitest";

import { TRANSLATE } from "../../../modules/plugin-config/rights.js";

import { createGetDocumentStalenessRoute, createDismissStalenessRoute } from "../route.js";
import type { StalenessConfig } from "../model.js";

const config: StalenessConfig = { availableCollections: new Set(), stalenessFactory: vi.fn() };

describe("the staleness routes (contract)", () => {
  it("GET /stale/:collection_slug/:collection_id is asked against translate", () => {
    expect(createGetDocumentStalenessRoute(config)).toMatchObject({
      method: "get",
      path: "/stale/:collection_slug/:collection_id",
      right: TRANSLATE,
    });
  });

  it("POST /stale/dismiss is asked against translate", () => {
    expect(createDismissStalenessRoute(config)).toMatchObject({
      method: "post",
      path: "/stale/dismiss",
      right: TRANSLATE,
    });
  });
});
