import { describe, it, expect, vi } from "vitest";
import type { PayloadRequest } from "payload";

import type { TranslatorAccess } from "../../../shared/index.js";
import type { TaskRunnerFactory } from "../../../modules/task-runner/index.js";

import { createEnqueueRoute } from "../route.js";
import type { EnqueueConfig } from "../model.js";
import { storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import { DEFAULT_MAX_DOCUMENTS_PER_REQUEST } from "../../../../settings.js";

const OPEN_ON_PURPOSE = {
  translate: () => true,
  translateInBulk: () => true,
  publish: () => true,
  manageJobs: () => true,
};
const config: EnqueueConfig = {
  availableCollections: new Set(),
  maxDocumentsPerRequest: DEFAULT_MAX_DOCUMENTS_PER_REQUEST,
  canHoldText: () => true,
  holdsText: () => true,
  access: {
    translate: () => true,
    translateInBulk: () => true,
    publish: () => true,
    manageJobs: () => true,
  },
};
const denyAccess: TranslatorAccess = {
  translate: vi.fn().mockReturnValue(false),
  translateInBulk: vi.fn().mockReturnValue(false),
  publish: vi.fn().mockReturnValue(false),
  manageJobs: vi.fn().mockReturnValue(false),
};

const noRuns = () => storeDouble();

describe("createEnqueueRoute (contract)", () => {
  it("registers POST at {basePath}/enqueue with the default basePath", () => {
    const endpoint = createEnqueueRoute(
      { create: vi.fn(), capabilities: { stop: true, run: true }, report: vi.fn() },
      noRuns,
      config,
      OPEN_ON_PURPOSE
    );
    expect(endpoint.path).toBe("/translator/enqueue");
    expect(endpoint.method).toBe("post");
  });

  it("honors a custom basePath", () => {
    const endpoint = createEnqueueRoute(
      { create: vi.fn(), capabilities: { stop: true, run: true }, report: vi.fn() },
      noRuns,
      config,
      OPEN_ON_PURPOSE,
      "/i18n"
    );
    expect(endpoint.path).toBe("/i18n/enqueue");
  });

  it("applies the access guard — a denied request gets 403 and never reaches the handler", async () => {
    const taskRunnerFactory: TaskRunnerFactory = {
      create: vi.fn(),
      capabilities: { stop: true, run: true },
      report: vi.fn(),
    };
    const endpoint = createEnqueueRoute(taskRunnerFactory, noRuns, config, denyAccess);

    const response = await endpoint.handler({
      user: { id: "editor" },
    } as unknown as PayloadRequest);

    expect(response.status).toBe(403);
    expect(denyAccess.translate).toHaveBeenCalled();
    expect(taskRunnerFactory.create).not.toHaveBeenCalled();
  });
});
