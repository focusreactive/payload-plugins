import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildParentAfterChangeHook } from "../../src/hooks/buildParentAfterChangeHook";
import { AB_CASCADE_CONTEXT_KEY, AB_PENDING_CONTEXT_KEY } from "../../src/constants";
import type { AbTestingPluginConfig, CollectionABConfig } from "../../src/types/config";

const applyVariantPercentage = vi.fn().mockResolvedValue(undefined);
const syncExperiment = vi.fn().mockResolvedValue(undefined);

vi.mock("../../src/utils/applyVariantPercentage", () => ({
  applyVariantPercentage: (...args: unknown[]) => applyVariantPercentage(...args),
}));
vi.mock("../../src/experiment/syncExperiment", () => ({
  syncExperiment: (...args: unknown[]) => syncExperiment(...args),
}));

const abConfig: CollectionABConfig = { generatePath: () => null };
const options = {
  collections: { pages: abConfig },
  storage: {} as never,
} as AbTestingPluginConfig;
const hook = buildParentAfterChangeHook({ collection: "pages", abConfig, options });

const run = (args: Record<string, unknown>) =>
  (hook as unknown as (a: Record<string, unknown>) => Promise<unknown>)({
    system: () => ({}),
    ...args,
  });

const entries = [
  { variantId: "v1", desired: 30, draftPercentage: 10, publishedPercentage: 10, isDirty: false },
];

function makeReq(context: Record<string, unknown> = {}) {
  return { payload: {}, context } as never;
}

const syncedParents = () => syncExperiment.mock.calls.map((call) => call[1]);

describe("buildParentAfterChangeHook", () => {
  beforeEach(() => {
    applyVariantPercentage.mockClear();
    syncExperiment.mockClear();
  });

  it("does nothing while a parent-driven cascade is running", async () => {
    const req = makeReq({ [AB_CASCADE_CONTEXT_KEY]: true, [AB_PENDING_CONTEXT_KEY]: entries });
    await run({ doc: { id: "p1", _status: "published" }, req });
    expect(applyVariantPercentage).not.toHaveBeenCalled();
    expect(syncExperiment).not.toHaveBeenCalled();
  });

  it("applies the plan as drafts when the original is saved as a draft", async () => {
    const req = makeReq({ [AB_PENDING_CONTEXT_KEY]: entries });
    await run({ doc: { id: "p1", _status: "draft" }, req });
    expect(applyVariantPercentage).toHaveBeenCalledTimes(1);
    expect(applyVariantPercentage.mock.calls[0]?.[0]).toMatchObject({ isPublish: false });
  });

  it("applies the plan and syncs the experiment once on publish", async () => {
    const req = makeReq({ [AB_PENDING_CONTEXT_KEY]: entries });
    await run({ doc: { id: "p1", _status: "published" }, req });
    expect(applyVariantPercentage.mock.calls[0]?.[0]).toMatchObject({ isPublish: true });
    expect(syncedParents()).toEqual(["p1"]);
  });

  it("clears both context keys so they cannot leak into a later operation", async () => {
    const context: Record<string, unknown> = { [AB_PENDING_CONTEXT_KEY]: entries };
    await run({ doc: { id: "p1", _status: "published" }, req: makeReq(context) });
    expect(context[AB_PENDING_CONTEXT_KEY]).toBeUndefined();
    expect(context[AB_CASCADE_CONTEXT_KEY]).toBeUndefined();
  });

  it("propagates a write failure and still clears the cascade flag", async () => {
    applyVariantPercentage.mockRejectedValueOnce(new Error("variant vanished"));
    const context: Record<string, unknown> = { [AB_PENDING_CONTEXT_KEY]: entries };
    await expect(
      run({ doc: { id: "p1", _status: "published" }, req: makeReq(context) })
    ).rejects.toThrow("variant vanished");
    expect(context[AB_CASCADE_CONTEXT_KEY]).toBeUndefined();
  });

  it("syncs the parent of a variant that was saved", async () => {
    await run({ doc: { id: "v1", _status: "published", _abVariantOf: "p1" }, req: makeReq() });
    expect(syncedParents()).toEqual(["p1"]);
  });

  it("syncs the old parent too when a variant moves to another parent", async () => {
    await run({
      doc: { id: "v1", _status: "published", _abVariantOf: "p2" },
      previousDoc: { id: "v1", _abVariantOf: "p1" },
      req: makeReq(),
    });
    expect(syncedParents()).toEqual(["p1", "p2"]);
  });
});
