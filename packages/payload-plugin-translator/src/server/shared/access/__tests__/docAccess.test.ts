import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Payload } from "payload";

import { evaluatorsDouble } from "./fixtures/evaluatorsDouble.js";

vi.mock("payload", async (importOriginal) => ({
  ...(await importOriginal<typeof import("payload")>()),
  docAccessOperation: vi.fn(),
  docAccessOperationGlobal: vi.fn(),
}));

const mocked = async () => {
  const payloadModule = await import("payload");
  return {
    collection: payloadModule.docAccessOperation as unknown as ReturnType<typeof vi.fn>,
    global: payloadModule.docAccessOperationGlobal as unknown as ReturnType<typeof vi.fn>,
  };
};

const { evaluateAccess } = await import("../docAccess.js");
const { PermissionCheckFailed } = await import("../PermissionCheckFailed.js");

const REQ = { marker: "req" } as never;

const payloadHolding = (holds: { collection?: boolean; global?: boolean }) =>
  ({
    collections: holds.collection === false ? {} : { header: { config: { slug: "header" } } },
    globals: { config: holds.global === false ? [] : [{ slug: "header" }] },
  }) as unknown as Payload;

describe("evaluateAccess — the one place that asks Payload's access evaluators", () => {
  let double: ReturnType<typeof evaluatorsDouble>;

  beforeEach(async () => {
    double = evaluatorsDouble({
      collections: { header: { update: true } },
      globals: { header: {} },
    });
    const { collection, global } = await mocked();
    collection.mockImplementation(double.collection);
    global.mockImplementation(double.global);
  });

  it("asks the collection evaluator, with the id, for a collection address", async () => {
    const answer = await evaluateAccess({
      payload: payloadHolding({}),
      document: { kind: "collection", collection: "header", id: "a" },
      data: { t: 1 },
      req: REQ,
    });

    expect(answer).toStrictEqual({ update: true });
    expect(double.asked.map((a) => [a.kind, a.slug])).toStrictEqual([["collection", "header"]]);
    expect(double.asked[0]?.args).toMatchObject({ id: "a", data: { t: 1 }, req: REQ });
  });

  it("asks the global evaluator, with the global's config and no id, for a global address of the same slug", async () => {
    const answer = await evaluateAccess({
      payload: payloadHolding({}),
      document: { kind: "global", global: "header" },
      data: { t: 1 },
      req: REQ,
    });

    expect(answer).toStrictEqual({});
    expect(double.asked.map((a) => [a.kind, a.slug])).toStrictEqual([["global", "header"]]);
    expect(Object.keys(double.asked[0]?.args ?? {}).sort()).toStrictEqual([
      "data",
      "globalConfig",
      "req",
    ]);
  });

  it("refuses to evaluate a global that has no config on the instance, rather than guess", async () => {
    const ask = evaluateAccess({
      payload: payloadHolding({ global: false }),
      document: { kind: "global", global: "header" },
      data: {},
      req: REQ,
    });

    await expect(ask).rejects.toBeInstanceOf(PermissionCheckFailed);
    expect(double.asked).toHaveLength(0);
  });

  it("refuses to evaluate a collection that has no config on the instance", async () => {
    const ask = evaluateAccess({
      payload: payloadHolding({ collection: false }),
      document: { kind: "collection", collection: "header", id: "a" },
      data: {},
      req: REQ,
    });

    await expect(ask).rejects.toBeInstanceOf(PermissionCheckFailed);
    expect(double.asked).toHaveLength(0);
  });

  it("wraps what a host rule throws, and keeps the cause", async () => {
    const cause = new Error("rule threw");
    (await mocked()).global.mockRejectedValue(cause);

    const ask = evaluateAccess({
      payload: payloadHolding({}),
      document: { kind: "global", global: "header" },
      data: {},
      req: REQ,
    });

    await expect(ask).rejects.toMatchObject({ cause });
    await expect(ask).rejects.toBeInstanceOf(PermissionCheckFailed);
  });
});
