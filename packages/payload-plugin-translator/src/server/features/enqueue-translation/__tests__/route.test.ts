import { describe, it, expect, vi } from "vitest";

import { DEFAULT_MAX_DOCUMENTS_PER_REQUEST } from "../../../../settings.js";
import { TRANSLATE, TRANSLATE_IN_BULK } from "../../../modules/plugin-config/rights.js";

import { createEnqueueListRoute, createEnqueueRoute } from "../route.js";
import type { EnqueueConfig } from "../model.js";
import { storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";

const config: EnqueueConfig = {
  managed: { collections: new Set(), globals: new Set<string>() },
  maxDocumentsPerRequest: DEFAULT_MAX_DOCUMENTS_PER_REQUEST,
  canHoldText: () => true,
  holdsText: () => true,
  mayPublish: async () => true,
};
const runner = { create: vi.fn(), capabilities: { stop: true, run: true }, report: vi.fn() };

describe("the enqueue routes (contract)", () => {
  it("POST /enqueue is asked against translate", () => {
    const [route] = createEnqueueRoute(runner, () => storeDouble(), config);

    expect(route).toMatchObject({ method: "post", path: "/enqueue", right: TRANSLATE });
  });

  it("POST /enqueue-list is asked against translateInBulk of the document-translation module", () => {
    const route = createEnqueueListRoute(runner, () => storeDouble(), config);

    expect(route).toMatchObject({
      method: "post",
      path: "/enqueue-list",
      right: TRANSLATE_IN_BULK,
    });
  });
});
