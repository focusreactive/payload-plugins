import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DocumentTranslationState } from "../../../../types/wire/DocumentTranslationState.js";
import { inMemoryRunRecordStore } from "../../../modules/runs/__tests__/fixtures/inMemoryRunRecordStore.js";
import { SIGNED_IN } from "../../../shared/access/__tests__/runCases.js";
import {
  FAILED_RUN_BY,
  readConfig,
  readRequestFor,
} from "../../get-document-state/__tests__/documentReadDoubles.js";
import { aRetryingRunner } from "../../_lib/__tests__/fixtures/aRetryingRunner.js";
import { AVAILABLE, aRunnerFactory } from "./fixtures.js";

vi.mock("../../../shared/access/refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

const { RetryTranslationHandler } = await import("../handler.js");
const { GetDocumentStateHandler } = await import("../../get-document-state/handler.js");

describe("after a retry the document reads queued, and Run now is offered", () => {
  let store: ReturnType<typeof inMemoryRunRecordStore>;

  beforeEach(() => {
    store = inMemoryRunRecordStore();
    const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
    store.rows.push({ ...FAILED_RUN_BY(SIGNED_IN), settledAt: hourAgo });
  });

  const stateRead = async () => {
    const handler = new GetDocumentStateHandler(
      readConfig(async () => false),
      () => store
    );
    const response = await handler.handle(readRequestFor(SIGNED_IN));
    return ((await response.json()) as { data: DocumentTranslationState }).data;
  };

  it("reads failed before, and queued with may.run after, the document route", async () => {
    expect((await stateRead()).run).toMatchObject({ status: "failed" });
    const { runner } = aRetryingRunner();
    const handler = new RetryTranslationHandler(
      { ...AVAILABLE, managed: { collections: new Set(["posts"]), globals: new Set() } } as never,
      aRunnerFactory(runner),
      () => store
    );
    const request = readRequestFor(SIGNED_IN);
    (request.payload as unknown as { db: unknown }).db = {};

    const response = await handler.handle(request);

    expect(response.status).toBe(204);
    const { run } = await stateRead();
    expect(run).toMatchObject({ status: "queued", may: { run: true } });
  });
});
