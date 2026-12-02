import { afterEach, describe, expect, it, vi } from "vitest";

import { payloadGlobalAdapter } from "../../src/adapters/payloadGlobal";

const serve = (body: unknown) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(body));

afterEach(() => {
  vi.restoreAllMocks();
});

describe("payloadGlobalAdapter.read", () => {
  const { read } = payloadGlobalAdapter({ serverURL: "http://localhost:3000" });

  it("returns the variants stored under the key", async () => {
    serve({ manifest: { "/about": [{ bucket: "about--a" }] } });
    expect(await read("/about")).toEqual([{ bucket: "about--a" }]);
  });

  it("looks up own keys only", async () => {
    serve({ manifest: {} });
    for (const key of ["constructor", "__proto__", "toString", "hasOwnProperty"]) {
      expect(await read(key)).toBeNull();
    }
  });

  it("ignores an entry that is not a list", async () => {
    serve({ manifest: { "/about": { bucket: "about--a" } } });
    expect(await read("/about")).toBeNull();
  });
});
