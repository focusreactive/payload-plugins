import { vi } from "vitest";
import type { CollectionSlug, Payload, PayloadRequest } from "payload";

import type { RunRecord } from "../../../modules/runs/index.js";
import { runRow, storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import type { TaskRunner } from "../../../modules/task-runner/index.js";

export const ANNA = { id: "anna", collection: "users" };

export const AVAILABLE = {
  managed: {
    collections: new Set<CollectionSlug>(["posts" as CollectionSlug]),
    globals: new Set<string>(["header"]),
  },
  mayManageJobs: async () => true,
  failedWindowMs: 259_200_000,
  maxDocumentsPerRequest: 3,
};

export const failedRun = (over: Partial<RunRecord> = {}): RunRecord => {
  return runRow({
    handle: "run-1",
    collectionSlug: "posts" as CollectionSlug,
    collectionId: "d1",
    requesterId: "anna",
    requesterCollection: "users",
    outcome: "failed",
    startedAt: "2026-10-27T10:00:01.000Z",
    settledAt: "2026-10-27T10:01:00.000Z",
    ...over,
  });
};

export const aRunnerFactory = (runner: TaskRunner) => ({
  create: vi.fn().mockReturnValue(runner),
  capabilities: { stop: true, run: true, retry: true },
  report: vi.fn(),
});

export const documentRequest = (params: Record<string, string>): PayloadRequest => {
  return {
    payload: {
      config: { localization: { defaultLocale: "en", locales: ["en", "de"] } },
      collections: {},
      globals: { config: [{ slug: "header" }] },
      db: {},
      findByID: async () => ({ id: "d1" }),
      findGlobal: async () => ({ tagline: "x" }),
    } as unknown as Payload,
    user: ANNA,
    routeParams: params,
  } as unknown as PayloadRequest;
};

export { storeDouble };
