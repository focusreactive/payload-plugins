import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DocumentTranslationState } from "../../../../types/wire/DocumentTranslationState.js";
import { RUN_CASES, SIGNED_IN } from "../../../shared/access/__tests__/runCases.js";
import { runRow } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";

import { QUEUED_RUN_BY, readConfig, readRequestFor, runsStoreOf } from "./documentReadDoubles.js";

vi.mock("../../../shared/access/refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

const { GetDocumentStateHandler } = await import("../handler.js");
const { refusedTargets } = await import("../../../shared/access/refusedTargets.js");

const refusedTargetsMock = vi.mocked(refusedTargets);

const readRun = async (
  rows: ReturnType<typeof runRow>[],
  mayManageJobs: () => Promise<boolean>
): Promise<DocumentTranslationState["run"]> => {
  const handler = new GetDocumentStateHandler(readConfig(mayManageJobs), runsStoreOf(rows));
  const response = await handler.handle(readRequestFor(SIGNED_IN));
  return ((await response.json()) as { data: DocumentTranslationState }).data.run;
};

describe("whether the signed-in user may act on the document's run", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    refusedTargetsMock.mockResolvedValue(new Set<string>());
  });

  it.each(RUN_CASES)("reads $name as mayAct $mayAct", async (theCase) => {
    refusedTargetsMock.mockResolvedValue(new Set(theCase.mayUpdateDocument ? [] : ["doc-1"]));

    const run = await readRun([QUEUED_RUN_BY(theCase.requester)], async () => theCase.manageJobs);

    expect(run?.mayAct).toBe(theCase.mayAct);
  });

  it("makes no access check when no run is shown", async () => {
    const mayManageJobs = vi.fn().mockResolvedValue(true);

    const run = await readRun([], mayManageJobs);

    expect(run).toBeNull();
    expect(refusedTargetsMock).not.toHaveBeenCalled();
    expect(mayManageJobs).not.toHaveBeenCalled();
  });

  it("does not ask for the right to manage jobs on the caller's own run", async () => {
    const mayManageJobs = vi.fn().mockResolvedValue(false);

    await readRun([QUEUED_RUN_BY(SIGNED_IN)], mayManageJobs);

    expect(mayManageJobs).not.toHaveBeenCalled();
  });
});
