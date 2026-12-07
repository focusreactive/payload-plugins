import type { Gate } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug } from "payload";
import { vi } from "vitest";

import type { Task, TaskRunner } from "../../../modules/task-runner/index.js";
import type { TranslatorAccess } from "../../../shared/index.js";
import { asRequester } from "../../../shared/payload/RequestScope.shapes.js";
import { EDITOR } from "./panelHarness.js";

export const allow = (() => true) as unknown as Gate;
export const deny = (() => false) as unknown as Gate;

export const accessWith = (overrides: Partial<TranslatorAccess> = {}): TranslatorAccess => ({
  translate: allow,
  translateInBulk: allow,
  publish: allow,
  manageJobs: deny,
  ...overrides,
});

export const OTHER_USER = asRequester(2, "users");

export const task = (overrides: Partial<Task> & { documentId?: string } = {}): Task => {
  const { documentId = "doc-1", ...rest } = overrides;
  return {
    id: "job-1",
    status: "pending",
    input: {
      collectionSlug: "posts" as CollectionSlug,
      collectionId: documentId,
      sourceLng: "en",
      targetLng: "de",
      strategy: "overwrite",
      publishOnTranslation: false,
    },
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T01:00:00Z",
    cancelled: false,
    requester: asRequester(EDITOR.id, EDITOR.collection),
    ...rest,
  };
};

export const runnerWith = (tasks: Task[]): TaskRunner =>
  ({
    enqueue: vi.fn(),
    cancel: vi.fn().mockResolvedValue(undefined),
    run: vi.fn().mockResolvedValue({ success: true }),
    findByIds: vi.fn(async (ids: string[]) => tasks.filter((t) => ids.includes(t.id))),
    findByCollection: vi.fn(async () => tasks),
  }) as unknown as TaskRunner;

export const callerUpdating = (...documents: string[]) => ({
  can: vi.fn(async (_operation: string, { id }: { id: string }) => documents.includes(id)),
  find: vi.fn(async ({ where }: { where: { id: { in: string[] } } }) => ({
    docs: where.id.in.filter((id) => documents.includes(id)).map((id) => ({ id })),
    totalDocs: 0,
  })),
});

export const everyDocumentExists = () => ({
  find: async ({ where }: { where: { id: { in: string[] } } }) => ({
    docs: where.id.in.map((id) => ({ id })),
  }),
});
