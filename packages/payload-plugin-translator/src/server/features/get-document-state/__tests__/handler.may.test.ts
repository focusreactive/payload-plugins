import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DocumentTranslationState } from "../../../../types/wire/DocumentTranslationState.js";
import { RUN_CASES, SIGNED_IN } from "../../../shared/access/__tests__/runCases.js";
import { runRow } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";

import {
  FAILED_RUN_BY,
  QUEUED_RUN_BY,
  readConfig,
  readRequestFor,
  runsStoreOf,
} from "./documentReadDoubles.js";

vi.mock("../../../shared/access/refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

const { GetDocumentStateHandler } = await import("../handler.js");
const { refusedTargets } = await import("../../../shared/access/refusedTargets.js");

const refusedTargetsMock = vi.mocked(refusedTargets);

const readWith = async (
  rows: ReturnType<typeof runRow>[],
  mayManageJobs: () => Promise<boolean>
) => {
  const handler = new GetDocumentStateHandler(readConfig(mayManageJobs), runsStoreOf(rows));
  const response = await handler.handle(readRequestFor(SIGNED_IN));
  const { run } = ((await response.json()) as { data: DocumentTranslationState }).data;
  return run;
};

describe("what the signed-in user may do with the document's run", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    refusedTargetsMock.mockResolvedValue(new Set<string>());
  });

  it.each(RUN_CASES)("reads $name as $may", async (theCase) => {
    refusedTargetsMock.mockResolvedValue(new Set(theCase.mayUpdateDocument ? [] : ["doc-1"]));

    const run = await readWith([QUEUED_RUN_BY(theCase.requester)], async () => theCase.manageJobs);

    expect(run?.may).toEqual(theCase.may);
  });

  it("makes no access check and asks for no live runs when no run is shown", async () => {
    const mayManageJobs = vi.fn().mockResolvedValue(true);
    const findLiveForDocuments = vi.fn().mockResolvedValue([]);
    const handler = new GetDocumentStateHandler(readConfig(mayManageJobs), () => ({
      ...runsStoreOf([])(),
      findLiveForDocuments,
    }));

    const response = await handler.handle(readRequestFor(SIGNED_IN));
    const { run } = ((await response.json()) as { data: DocumentTranslationState }).data;

    expect(run).toBeNull();
    expect(refusedTargetsMock).not.toHaveBeenCalled();
    expect(mayManageJobs).not.toHaveBeenCalled();
    expect(findLiveForDocuments).not.toHaveBeenCalled();
  });

  it("does not ask for the right to manage jobs on the caller's own run", async () => {
    const mayManageJobs = vi.fn().mockResolvedValue(false);

    await readWith([QUEUED_RUN_BY(SIGNED_IN)], mayManageJobs);

    expect(mayManageJobs).not.toHaveBeenCalled();
  });

  it("may not cancel a run that is no longer live, and asks nothing more to say so", async () => {
    const mayManageJobs = vi.fn().mockResolvedValue(true);

    const run = await readWith([FAILED_RUN_BY({ id: "bob", collection: "users" })], mayManageJobs);

    expect(run?.status).toBe("failed");
    expect(run?.may).toEqual({ run: true, cancel: false });
    expect(mayManageJobs).toHaveBeenCalledTimes(1);
  });

  it("reads the live runs by the call the cancel route makes", async () => {
    const double = runsStoreOf([QUEUED_RUN_BY(SIGNED_IN)])();
    const handler = new GetDocumentStateHandler(
      readConfig(async () => false),
      () => double
    );

    await handler.handle(readRequestFor(SIGNED_IN));

    expect(double.findLiveForDocuments).toHaveBeenCalledWith("posts", ["doc-1"]);
  });

  it("asks each rule once on another user's live run, so a third check would show", async () => {
    const mayManageJobs = vi.fn().mockResolvedValue(true);

    await readWith([QUEUED_RUN_BY({ id: "bob", collection: "users" })], mayManageJobs);

    expect(mayManageJobs).toHaveBeenCalledTimes(2);
    expect(refusedTargetsMock).toHaveBeenCalledTimes(2);
  });

  it("may not cancel when one of the live runs is refused, though another is the caller's", async () => {
    const own = QUEUED_RUN_BY(SIGNED_IN);
    const theirs = runRow({
      ...QUEUED_RUN_BY({ id: "bob", collection: "users" }),
      handle: "run-0",
      queuedAt: "2026-11-01T08:00:00.000Z",
    });

    const run = await readWith([own, theirs], async () => false);

    expect(run?.may).toEqual({ run: true, cancel: false });
  });
});
