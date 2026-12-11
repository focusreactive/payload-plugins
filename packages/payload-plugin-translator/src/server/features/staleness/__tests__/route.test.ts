import { describe, it, expect, vi } from "vitest";

import { TRANSLATE } from "../../../modules/plugin-config/rights.js";

import { createGetDocumentStalenessRoute, createDismissStalenessRoute } from "../route.js";
import type { StalenessConfig } from "../model.js";

const config: StalenessConfig = {
  managed: { collections: new Set(), globals: new Set<string>() },
  stalenessFactory: vi.fn(),
};

describe("the staleness routes (contract)", () => {
  it("GET /stale/:collection_slug/:collection_id is asked against translate", () => {
    expect(createGetDocumentStalenessRoute(config)[0]).toMatchObject({
      method: "get",
      path: "/stale/:collection_slug/:collection_id",
      right: TRANSLATE,
    });
  });

  it("POST /stale/dismiss is asked against translate", () => {
    expect(createDismissStalenessRoute(config)[0]).toMatchObject({
      method: "post",
      path: "/stale/dismiss",
      right: TRANSLATE,
    });
  });
});
