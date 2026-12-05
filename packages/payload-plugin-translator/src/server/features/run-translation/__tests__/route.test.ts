import { describe, it, expect, vi } from "vitest";
import type { CollectionSlug, PayloadRequest } from "payload";

import type { TranslatorAccess } from "../../../shared/index.js";
import type { TaskRunnerFactory } from "../../../modules/task-runner/index.js";

import { createRunRoute } from "../route.js";
import { storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";

const AVAILABLE = {
  availableCollections: new Set<CollectionSlug>(),
  access: {
    translate: () => true,
    translateInBulk: () => true,
    publish: () => true,
    manageJobs: () => true,
  },
};

const OPEN_ON_PURPOSE = {
  translate: () => true,
  translateInBulk: () => true,
  publish: () => true,
  manageJobs: () => true,
};
// Route-contract test: pin path + method + access-guard wiring so the Phase 1
// relocation of route registration stays behaviour-preserving. Handler logic
// and the shared wrappers have their own unit tests.
const denyAccess: TranslatorAccess = {
  translate: vi.fn().mockReturnValue(false),
  translateInBulk: vi.fn().mockReturnValue(false),
  publish: vi.fn().mockReturnValue(false),
  manageJobs: vi.fn().mockReturnValue(false),
};

const noRuns = () => storeDouble();

describe("createRunRoute (contract)", () => {
  it("registers POST at the document's address with the default basePath", () => {
    const endpoint = createRunRoute(
      AVAILABLE,
      { create: vi.fn(), capabilities: { stop: true, run: true }, report: vi.fn() },
      noRuns,
      OPEN_ON_PURPOSE
    );
    expect(endpoint.path).toBe("/translator/run/:collection_slug/:collection_id");
    expect(endpoint.method).toBe("post");
  });

  it("honors a custom basePath", () => {
    const endpoint = createRunRoute(
      AVAILABLE,
      { create: vi.fn(), capabilities: { stop: true, run: true }, report: vi.fn() },
      noRuns,
      OPEN_ON_PURPOSE,
      "/i18n"
    );
    expect(endpoint.path).toBe("/i18n/run/:collection_slug/:collection_id");
  });

  it("applies the access guard — a denied request gets 403 and never reaches the handler", async () => {
    const taskRunnerFactory: TaskRunnerFactory = {
      create: vi.fn(),
      capabilities: { stop: true, run: true },
      report: vi.fn(),
    };
    const endpoint = createRunRoute(AVAILABLE, taskRunnerFactory, noRuns, denyAccess);

    const response = await endpoint.handler({
      user: { id: "editor" },
    } as unknown as PayloadRequest);

    expect(response.status).toBe(403);
    expect(denyAccess.translate).toHaveBeenCalled();
    expect(taskRunnerFactory.create).not.toHaveBeenCalled();
  });
});
