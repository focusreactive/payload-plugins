import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Payload, PayloadRequest } from "payload";

import type { RunAssignment } from "../../../modules/task-runner/types.js";

vi.mock("../refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

const { authorisedToStart } = await import("../authorisedToStart.js");
const { authorisedHandles } = await import("../authorisedHandles.js");
const { refusedTargets } = await import("../refusedTargets.js");

const req = {
  payload: { collections: {} } as unknown as Payload,
  user: { id: "anna", collection: "users", _strategy: "local-jwt" },
} as unknown as PayloadRequest;

const granting = (manageJobs: boolean) => vi.fn().mockResolvedValue(manageJobs);

const run = (startedBy: RunAssignment["startedBy"]): RunAssignment => {
  return {
    handle: "h1" as RunAssignment["handle"],
    collectionSlug: "posts" as RunAssignment["collectionSlug"],
    collectionId: "p1",
    startedBy,
  };
};

const HERS = run({ id: "anna", collection: "users" });
const HIS = run({ id: "bob", collection: "users" });
const NOBODYS = run(null);

describe("who may start a run", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (refusedTargets as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(new Set<string>());
  });

  it("refuses a run with no requester even for an operator, since nobody can be named to run it as", async () => {
    const mayManageJobs = granting(true);

    const { authorised, refused } = await authorisedToStart({
      req,
      mayManageJobs,
      runs: [NOBODYS],
    });

    expect(authorised).toHaveLength(0);
    expect(refused).toEqual(["h1"]);
    expect(mayManageJobs).not.toHaveBeenCalled();
  });

  it.each([
    ["her own run", HERS, false],
    ["his run, with the right to manage jobs", HIS, true],
    ["his run, without it", HIS, false],
  ])("answers as the rule for acting on a run does for %s", async (_name, theRun, manageJobs) => {
    const start = await authorisedToStart({
      req,
      mayManageJobs: granting(manageJobs),
      runs: [theRun],
    });
    const act = await authorisedHandles({
      req,
      mayManageJobs: granting(manageJobs),
      runs: [theRun],
    });

    expect(start).toEqual(act);
  });

  it("keeps the refusal for a document the caller may not edit", async () => {
    (refusedTargets as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(new Set(["p1"]));

    const { authorised, refused } = await authorisedToStart({
      req,
      mayManageJobs: granting(true),
      runs: [HERS],
    });

    expect(authorised).toHaveLength(0);
    expect(refused).toEqual(["h1"]);
  });

  it("sorts several runs, each on its own", async () => {
    const second = { ...HIS, handle: "h2" as RunAssignment["handle"] };
    const third = { ...NOBODYS, handle: "h3" as RunAssignment["handle"] };

    const { authorised, refused } = await authorisedToStart({
      req,
      mayManageJobs: granting(false),
      runs: [HERS, second, third],
    });

    expect(authorised).toEqual(["h1"]);
    expect(refused).toEqual(["h2", "h3"]);
  });
});
