import type { PayloadJob } from "../../store/types.js";

export const WORKFLOW = "translate_document";

export type FakeJob = PayloadJob & { workflowSlug: string };

export function aJob(overrides: Partial<FakeJob> = {}): FakeJob {
  return {
    id: "job-1",
    workflowSlug: WORKFLOW,
    hasError: true,
    processing: false,
    completedAt: null,
    error: null,
    waitUntil: null,
    createdAt: "2026-12-14T10:00:00.000Z",
    updatedAt: "2026-12-14T10:00:00.000Z",
    ...overrides,
  };
}
