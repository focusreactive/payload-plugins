import { afterEach, describe, expect, it, vi } from "vitest";
import type { Payload } from "payload";
import type { ReactElement } from "react";

import type { TranslatorGate } from "../../../../../types/TranslatorAccess.types.js";
import {
  collaboratorsWith,
  payloadWith,
} from "../../../../../server/shared/access/__tests__/panelDoubles.js";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const GuardedTarget = (await import("../GuardedTarget.server.js")).default;

const CLIENT_REFERENCE = Symbol.for("react.client.reference");

const serverTarget = Object.assign(async () => null, { displayName: "server target" });
const clientTarget = Object.assign(() => null, { $$typeof: CLIENT_REFERENCE });

const importMap = {
  "/c/Server#default": serverTarget,
  "/c/Client#default": clientTarget,
  "/c/Cell#default": clientTarget,
};

const KINDS = [
  ["a server target", "/c/Server", serverTarget],
  ["a client target", "/c/Client", clientTarget],
  ["a list cell", "/c/Cell", clientTarget],
] as const;

const render = async (
  path: string,
  gate: TranslatorGate,
  overrides: { user?: unknown; extra?: object } = {}
) => {
  const { collaborators } = collaboratorsWith({
    user: "user" in overrides ? overrides.user : undefined,
  });
  const payload = Object.assign(payloadWith(), { importMap }) as unknown as Payload;
  return (await GuardedTarget(
    {
      target: { path },
      gate,
      props: { limit: 5 },
      payload,
      collectionSlug: "posts",
      cellData: "cell",
      rowData: { id: 1 },
      ...overrides.extra,
    },
    collaborators
  )) as ReactElement | null;
};

afterEach(() => vi.restoreAllMocks());

describe.each(KINDS)("the wrapper in front of %s", (_label, path, target) => {
  it("renders the target for a holder", async () => {
    const element = await render(path, () => true);

    expect(element?.type).toBe(target);
  });

  it("renders nothing when there is no user", async () => {
    const gate = vi.fn(() => true);

    expect(await render(path, gate, { user: null })).toBeNull();
    expect(gate).not.toHaveBeenCalled();
  });

  it.each([
    ["false", false],
    ["a truthy value that is not true", "yes"],
  ])("renders nothing when the gate answers %s", async (_name, answer) => {
    expect(await render(path, (() => answer) as unknown as TranslatorGate)).toBeNull();
  });

  it("renders nothing and logs once when the gate throws", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(
      await render(path, () => {
        throw new Error("boom");
      })
    ).toBeNull();
    expect(error).toHaveBeenCalledTimes(1);
  });

  it("rethrows a navigation signal", async () => {
    const navigating = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT" });

    await expect(
      render(path, () => {
        throw navigating;
      })
    ).rejects.toBe(navigating);
  });

  it("never lets the target see the gate or its own address", async () => {
    const element = await render(path, () => true);

    expect(Object.keys(element?.props as object)).not.toContain("gate");
    expect(Object.keys(element?.props as object)).not.toContain("target");
  });
});

describe("what a target receives", () => {
  it("a server target gets Payload's props with the host's props on top", async () => {
    const element = await render("/c/Server", () => true, { extra: { limit: 99, other: "kept" } });

    expect(element?.props).toMatchObject({ limit: 5, other: "kept", collectionSlug: "posts" });
  });

  it("a client target gets the host's props, and in a cell cellData and rowData, nothing of Payload's", async () => {
    const element = await render("/c/Client", () => true);

    expect(element?.props).toEqual({ limit: 5, cellData: "cell", rowData: { id: 1 } });
  });

  it("a client target gets no cellData when there is none", async () => {
    const element = await render("/c/Client", () => true, {
      extra: { cellData: undefined, rowData: undefined },
    });

    expect(element?.props).toEqual({ limit: 5 });
  });
});
