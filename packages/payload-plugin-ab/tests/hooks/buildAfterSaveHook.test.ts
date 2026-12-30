import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildAfterSaveHook } from "../../src/hooks/buildAfterSaveHook";
import {
  AB_CASCADE_CONTEXT_KEY,
  AB_PENDING_CONTEXT_KEY,
  AB_PREVIOUS_PARENTS_CONTEXT_KEY,
} from "../../src/constants";
import type { AbTestingPluginConfig, CollectionABConfig } from "../../src/types/config";

const applyVariantPercentage = vi.fn().mockResolvedValue(undefined);
const syncExperiment = vi.fn().mockResolvedValue(undefined);

vi.mock("../../src/utils/applyVariantPercentage", () => ({
  applyVariantPercentage: (...args: unknown[]) => applyVariantPercentage(...args),
}));
vi.mock("../../src/experiment/syncExperiment", () => ({
  syncExperiment: (...args: unknown[]) => syncExperiment(...args),
  unpublishWithOriginal: async () => {},
}));

const abConfig: CollectionABConfig = { generatePath: () => null };
const options = {
  collections: { pages: abConfig },
  storage: {} as never,
} as AbTestingPluginConfig;
const hook = buildAfterSaveHook({ collection: "pages", abConfig, options });

const run = ({
  stored,
  ...args
}: Record<string, unknown> & { stored: { id: string; [name: string]: unknown } }) =>
  (hook as unknown as (a: Record<string, unknown>) => Promise<unknown>)({
    system: () => ({ findByIDOrNull: async () => stored, lockUntilCommit: async () => {} }),
    operation: "updateByID",
    result: { id: stored.id },
    ...args,
  });

const PENDING_OF_P1 = `${AB_PENDING_CONTEXT_KEY}:pages:p1`;

const entries = [
  { variantId: "v1", desired: 30, draftPercentage: 10, publishedPercentage: 10, isDirty: false },
];

function makeReq(context: Record<string, unknown> = {}) {
  return { payload: { collections: {}, config: {} }, context } as never;
}

const syncedParents = () => syncExperiment.mock.calls.map((call) => call[1]);

describe("buildAfterSaveHook", () => {
  beforeEach(() => {
    applyVariantPercentage.mockClear();
    syncExperiment.mockClear();
  });

  it("does nothing for a page the plugin is saving itself", async () => {
    const req = makeReq({ [AB_CASCADE_CONTEXT_KEY]: ["pages:p1"], [PENDING_OF_P1]: entries });
    await run({ stored: { id: "p1", _status: "published" }, req });
    expect(applyVariantPercentage).not.toHaveBeenCalled();
    expect(syncExperiment).not.toHaveBeenCalled();
  });

  it("applies the plan as drafts when the original is saved as a draft", async () => {
    const req = makeReq({ [PENDING_OF_P1]: entries });
    await run({ stored: { id: "p1", _status: "draft" }, req });
    expect(applyVariantPercentage).toHaveBeenCalledTimes(1);
    expect(applyVariantPercentage.mock.calls[0]?.[0]).toMatchObject({ isPublish: false });
  });

  it("applies the plan and syncs the experiment once on publish", async () => {
    const req = makeReq({ [PENDING_OF_P1]: entries });
    await run({ stored: { id: "p1", _status: "published" }, req });
    expect(applyVariantPercentage.mock.calls[0]?.[0]).toMatchObject({ isPublish: true });
    expect(syncedParents()).toEqual(["p1"]);
  });

  it("takes the plan once and keeps the marks of its own writes off the request", async () => {
    const context: Record<string, unknown> = { [PENDING_OF_P1]: entries };
    await run({ stored: { id: "p1", _status: "published" }, req: makeReq(context) });
    expect(context[PENDING_OF_P1]).toBeUndefined();
    expect(context[AB_CASCADE_CONTEXT_KEY]).toBeUndefined();
  });

  it("propagates a write failure", async () => {
    applyVariantPercentage.mockRejectedValueOnce(new Error("variant vanished"));
    const context: Record<string, unknown> = { [PENDING_OF_P1]: entries };
    await expect(
      run({ stored: { id: "p1", _status: "published" }, req: makeReq(context) })
    ).rejects.toThrow("variant vanished");
  });

  it("leaves the plan of another page for that page", async () => {
    const context = { [`${AB_PENDING_CONTEXT_KEY}:pages:p2`]: entries };
    await run({ stored: { id: "p1" }, req: makeReq(context) });
    expect(applyVariantPercentage).not.toHaveBeenCalled();
    expect(Object.values(context)).toContain(entries);
  });

  it("syncs the parent of a variant that was saved", async () => {
    await run({ stored: { id: "v1", _status: "published", _abVariantOf: "p1" }, req: makeReq() });
    expect(syncedParents()).toEqual(["p1"]);
  });

  it("syncs the old parent and the page's own test too when a variant moves to another parent", async () => {
    await run({
      stored: { id: "v1", _status: "published", _abVariantOf: "p2" },
      req: makeReq({ [`${AB_PREVIOUS_PARENTS_CONTEXT_KEY}:pages:v1`]: ["p1"] }),
    });
    expect(syncedParents()).toEqual(["p1", "p2", "v1"]);
  });

  it("handles every document of a bulk update", async () => {
    await run({
      stored: { id: "p1" },
      operation: "update",
      result: { docs: [{ id: "p1" }, { id: "p2" }], errors: [] },
      req: makeReq(),
    });
    expect(syncedParents()).toEqual(["p1", "p2"]);
  });

  it("ignores reads and deletes", async () => {
    await run({
      stored: { id: "p1" },
      operation: "find",
      result: { docs: [{ id: "p1" }] },
      req: makeReq(),
    });
    expect(syncedParents()).toEqual([]);
  });
});
