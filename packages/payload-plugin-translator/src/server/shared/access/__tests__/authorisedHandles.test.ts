import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Payload, PayloadRequest } from "payload";

import type { TranslatorAccess } from "../types.js";
import type { RunAssignment } from "../../../modules/task-runner/types.js";

vi.mock("../refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

const { authorisedHandles } = await import("../authorisedHandles.js");
const { refusedTargets } = await import("../refusedTargets.js");

const ANNA = { id: "anna", collection: "users", _strategy: "local-jwt" };

const req = {
  payload: { collections: {} } as unknown as Payload,
  user: ANNA,
} as unknown as PayloadRequest;

const granting = (manageJobs: boolean): TranslatorAccess => {
  return {
    translate: vi.fn().mockResolvedValue(true),
    translateInBulk: vi.fn().mockResolvedValue(true),
    publish: vi.fn().mockResolvedValue(true),
    manageJobs: vi.fn().mockResolvedValue(manageJobs),
  };
};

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

const theDocumentIsUnreadable = () => {
  return (refusedTargets as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(new Set(["p1"]));
};

describe("who may act on a run", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (refusedTargets as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(new Set<string>());
  });

  it("lets the caller act on a run they queued, without asking for an operator's right", async () => {
    const access = granting(false);

    const { authorised } = await authorisedHandles({ req, access, runs: [HERS] });

    expect(authorised).toHaveLength(1);
    expect(
      access.manageJobs,
      "stopping work you just started must not need the right to touch other people's"
    ).not.toHaveBeenCalled();
  });

  it("asks for the right before acting on a run someone else queued", async () => {
    const access = granting(true);

    const { authorised, refused } = await authorisedHandles({ req, access, runs: [HIS] });

    expect(access.manageJobs).toHaveBeenCalled();
    expect(authorised).toHaveLength(1);
    expect(refused).toHaveLength(0);
  });

  it("refuses someone else's run without that right", async () => {
    const { authorised, refused } = await authorisedHandles({
      req,
      access: granting(false),
      runs: [HIS],
    });

    expect(authorised).toHaveLength(0);
    expect(refused).toEqual(["h1"]);
  });

  it("does not let the right stand in for being able to edit the document", async () => {
    theDocumentIsUnreadable();

    const { authorised, refused } = await authorisedHandles({
      req,
      access: granting(true),
      runs: [HIS],
    });

    expect(authorised).toHaveLength(0);
    expect(refused).toEqual(["h1"]);
  });

  it("treats a run that names nobody as nobody's, not as everyone's", async () => {
    const { authorised } = await authorisedHandles({
      req,
      access: granting(false),
      runs: [NOBODYS],
    });

    expect(authorised, "an unrecorded requester is not an owner everyone shares").toHaveLength(0);
  });

  it("lets the right clear a run that names nobody, so such work is not stranded", async () => {
    const { authorised } = await authorisedHandles({
      req,
      access: granting(true),
      runs: [NOBODYS],
    });

    expect(
      authorised,
      "a save with no actor behind it queues one of these; refusing everyone leaves it forever"
    ).toHaveLength(1);
  });
});
