import { vi } from "vitest";
import type { CollectionSlug, PayloadRequest } from "payload";

import { sourceFingerprinter } from "../../../../core/domain/content-projection/sourceFingerprinter.js";
import type { FieldLike } from "../../../../core/kernel/field-traversal/index.js";
import { runRow, storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import type { RunCase } from "../../../shared/access/__tests__/runCases.js";
import { translationLanguages } from "../../_lib/index.js";
import type { GetDocumentStateConfig } from "../model.js";

const fields: FieldLike[] = [{ name: "title", type: "text", localized: true }];
const schemaMap = new Map([["posts" as CollectionSlug, fields]]);

export const QUEUED_RUN_BY = (requester: RunCase["requester"]) => {
  return runRow({
    handle: "run-1",
    requesterId: requester?.id ?? null,
    requesterCollection: requester?.collection ?? null,
    queuedAt: "2026-11-01T09:00:00.000Z",
  });
};

export const readConfig = (
  mayManageJobs: GetDocumentStateConfig["mayManageJobs"]
): GetDocumentStateConfig => {
  return {
    managed: { collections: new Set(["posts"]), globals: new Set() },
    schemaMap,
    fingerprintOf: sourceFingerprinter(schemaMap, translationLanguages()),
    holdsText: () => true,
    failedWindowMs: 3 * 24 * 60 * 60 * 1000,
    mayManageJobs,
  };
};

export const runsStoreOf = (rows: ReturnType<typeof runRow>[]) => {
  return () =>
    storeDouble({
      findByDocument: vi.fn().mockResolvedValue(rows),
      findLiveOrUndeliveredSince: vi
        .fn()
        .mockResolvedValue(rows.filter((row) => row.outcome !== "delivered")),
      findDeliveredSince: vi.fn().mockResolvedValue([]),
      findLiveForDocuments: vi.fn().mockResolvedValue(rows.filter((row) => row.settledAt === null)),
    });
};

export const FAILED_RUN_BY = (requester: RunCase["requester"]) => {
  return runRow({
    ...QUEUED_RUN_BY(requester),
    startedAt: "2026-11-01T09:01:00.000Z",
    settledAt: "2026-11-01T09:02:00.000Z",
    outcome: "failed",
    error: "The provider refused",
  });
};

export const readRequestFor = (user: { id: string; collection: string }): PayloadRequest => {
  const payload = {
    collections: {},
    config: {
      localization: { defaultLocale: "en", locales: ["en", "de"] },
      collections: [{ slug: "posts", fields: [{ name: "title", type: "text" }] }],
      blocks: [],
    },
    logger: { warn: vi.fn() },
    findByID: vi.fn(async () => ({ id: "doc-1", title: "A title" })),
    find: vi.fn(async () => ({ docs: [] })),
  };
  return {
    payload,
    user,
    routeParams: { collection_slug: "posts", collection_id: "doc-1" },
  } as unknown as PayloadRequest;
};

const cancelBody = async () => {
  return { collection_slug: "posts", collection_id: ["doc-1"] };
};

export const cancelRequestFor = (user: { id: string; collection: string }): PayloadRequest => {
  const headers = new Headers({ "content-type": "application/json" });
  return { ...readRequestFor(user), json: cancelBody, headers } as PayloadRequest;
};
