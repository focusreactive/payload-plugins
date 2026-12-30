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

const run = ({
  stored,
  ...args
}: Record<string, unknown> & { stored: { id: string; [name: string]: unknown } }) =>
  (hook as unknown as (a: Record<string, unknown>) => Promise<unknown>)({
    system: () => ({ findByIDOrNull: async () => stored }),
    doc: { id: stored.id },
    ...args,
  });

const PENDING_OF_P1 = `${AB_PENDING_CONTEXT_KEY}:pages:p1`;

const entries = [
  { variantId: "v1", desired: 30, draftPercentage: 10, publishedPercentage: 10, isDirty: false },
];

function makeReq(context: Record<string, unknown> = {}) {
  return { payload: { collections: {} }, context } as never;
}

const syncedParents = () => syncExperiment.mock.calls.map((call) => call[1]);

describe("buildParentAfterChangeHook", () => {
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

  it("syncs the old parent too when a variant moves to another parent", async () => {
    await run({
      stored: { id: "v1", _status: "published", _abVariantOf: "p2" },
      previousDoc: { id: "v1", _abVariantOf: "p1" },
      req: makeReq(),
    });
    expect(syncedParents()).toEqual(["p1", "p2"]);
  });
});
