import { describe, expect, it, vi } from "vitest";
import { buildParentBeforeChangeHook } from "../../src/hooks/buildParentBeforeChangeHook";
import {
  AB_CASCADE_CONTEXT_KEY,
  AB_PENDING_CONTEXT_KEY,
  AB_PREVIOUS_PARENTS_CONTEXT_KEY,
} from "../../src/constants";

const PENDING_OF_P1 = `${AB_PENDING_CONTEXT_KEY}:pages:p1`;

const hook = buildParentBeforeChangeHook("pages");

function makeReq(results: Record<string, unknown>[][] = []) {
  let call = 0;
  const find = vi.fn().mockImplementation(() => {
    const docs = results[call] ?? [];
    call += 1;
    return Promise.resolve({ docs });
  });
  const context: Record<string, unknown> = {};
  return {
    req: { context } as never,
    system: () => ({ find, findByIDOrNull: async () => null }),
    find,
    context,
  };
}

const run = (args: Record<string, unknown>) =>
  (hook as unknown as (a: Record<string, unknown>) => Promise<unknown>)(args);

const variant = (id: string, pct: number, status = "published") => ({
  id,
  _abPassPercentage: pct,
  _status: status,
});

describe("buildParentBeforeChangeHook", () => {
  it("does nothing for a page the plugin is saving itself", async () => {
    const { req, system, find, context } = makeReq();
    context[AB_CASCADE_CONTEXT_KEY] = ["pages:p1"];
    await run({
      data: { _abPendingPercentages: { v1: 30 } },
      originalDoc: { id: "p1" },
      req,
      system,
      operation: "update",
    });
    expect(find).not.toHaveBeenCalled();
  });

  it("does not query when a draft is saved with no pending changes", async () => {
    const { req, system, find } = makeReq();
    await run({
      data: { _status: "draft" },
      originalDoc: { id: "p1" },
      req,
      system,
      operation: "update",
    });
    expect(find).not.toHaveBeenCalled();
  });

  it("queries on publish even with no pending changes, to flush earlier draft percentages", async () => {
    const { req, system, find, context } = makeReq([
      [variant("v1", 30, "draft")],
      [variant("v1", 10)],
    ]);
    await run({
      data: { _status: "published" },
      originalDoc: { id: "p1" },
      req,
      system,
      operation: "update",
    });
    expect(find).toHaveBeenCalledTimes(2);
    expect(context[PENDING_OF_P1]).toMatchObject([{ variantId: "v1", desired: 30 }]);
  });

  it("drops pending ids whose variant no longer exists", async () => {
    const { req, system, context } = makeReq([[variant("v1", 10)], [variant("v1", 10)]]);
    await run({
      data: { _status: "published", _abPendingPercentages: { v1: 30, ghost: 40 } },
      originalDoc: { id: "p1" },
      req,
      system,
      operation: "update",
    });
    expect(context[PENDING_OF_P1]).toHaveLength(1);
  });

  it("accepts a total of exactly 99", async () => {
    const { req, system, context } = makeReq([
      [variant("v1", 10), variant("v2", 9)],
      [variant("v1", 10), variant("v2", 9)],
    ]);
    await run({
      data: { _status: "published", _abPendingPercentages: { v1: 90 } },
      originalDoc: { id: "p1" },
      req,
      system,
      operation: "update",
    });
    expect(context[PENDING_OF_P1]).toHaveLength(1);
  });

  it("rejects a total above 99 before writing anything", async () => {
    const { req, system, context } = makeReq([
      [variant("v1", 10), variant("v2", 10)],
      [variant("v1", 10), variant("v2", 10)],
    ]);
    await expect(
      run({
        data: { _status: "published", _abPendingPercentages: { v1: 90 } },
        originalDoc: { id: "p1" },
        req,
        system,
        operation: "update",
      })
    ).rejects.toMatchObject({
      name: "ValidationError",
      data: { errors: [{ message: expect.stringMatching(/100%/u) }] },
    });
    expect(context[PENDING_OF_P1]).toBeUndefined();
  });

  it("validates a directly saved variant against its siblings' draft percentages", async () => {
    const { req, system, find } = makeReq([[variant("s1", 50)]]);
    await run({
      data: { _abVariantOf: "p1", _abPassPercentage: 49 },
      originalDoc: { id: "v1", _abVariantOf: "p1" },
      req,
      system,
      operation: "update",
    });
    expect(find.mock.calls[0]?.[0]).toMatchObject({ draft: true });
  });

  it("rejects a directly saved variant that pushes the total above 99", async () => {
    const { req, system } = makeReq([[variant("s1", 50)]]);
    await expect(
      run({
        data: { _abVariantOf: "p1", _abPassPercentage: 50 },
        originalDoc: { id: "v1", _abVariantOf: "p1" },
        req,
        system,
        operation: "update",
      })
    ).rejects.toMatchObject({
      name: "ValidationError",
      data: { errors: [{ message: expect.stringMatching(/49%/u) }] },
    });
  });

  it("counts the stored share of a variant that moves to another original without sending a share", async () => {
    const { req, system } = makeReq([[variant("v2", 60)]]);
    await expect(
      run({
        data: { _abVariantOf: "p2" },
        originalDoc: { id: "v1", _abVariantOf: "p1", _abPassPercentage: 50 },
        req,
        system,
        operation: "update",
      })
    ).rejects.toThrow();
  });

  it("keeps the original a page left when the same request saves the page again", async () => {
    const { req, system, context } = makeReq();
    const save = (from: string | null) =>
      run({
        data: { _abVariantOf: null, _status: "draft" },
        originalDoc: { id: "v1", _abVariantOf: from },
        req,
        system,
        operation: "update",
      });
    await save("p1");
    await save(null);
    expect(context[`${AB_PREVIOUS_PARENTS_CONTEXT_KEY}:pages:v1`]).toEqual(["p1"]);
  });

  it.each([
    ["create", { price: 1, tenant: "t1", _abVariantOf: "p1" }],
    ["update", null],
  ])("keeps a new variant in the tenant of its original on %s", async (operation, expected) => {
    const inTenant = buildParentBeforeChangeHook("pages", { tenantField: "tenant" });
    const { req, find } = makeReq();
    const system = () => ({ find, findByIDOrNull: async () => ({ id: "p1", tenant: "t1" }) });
    const save = inTenant({
      data: { price: 1, _abVariantOf: "p1" },
      ...(operation === "update" && { originalDoc: { id: "v1", tenant: "t2" } }),
      operation,
      req,
      system,
    } as never);
    await (expected
      ? expect(save).resolves.toMatchObject(expected)
      : expect(save).rejects.toThrow(/invalid/u));
  });
});
