import type { PayloadRequest } from "payload";
import { describe, expect, it } from "vitest";

import { serviceKey } from "../../src";

const requestOf = (
  user: object,
  method: string | undefined,
  depth: { query?: unknown; body?: unknown; url?: string } = {}
) =>
  ({
    user,
    method,
    query: "query" in depth ? { depth: depth.query } : {},
    searchParams: new URLSearchParams(depth.url),
    data: "body" in depth ? { depth: depth.body } : undefined,
    payload: {
      config: { admin: { user: "users" }, defaultDepth: 2 },
      collections: { users: { config: { access: {} } } },
    },
  }) as unknown as PayloadRequest;

const admits = async (collection: string, user: object, method: string | undefined = "GET") =>
  await serviceKey(collection, { maxDepth: 3 })({ req: requestOf(user, method) });

const client = { id: 1, collection: "site-clients", _strategy: "api-key" };

describe("serviceKey", () => {
  it("admits an API key of the named collection on a GET request", async () => {
    expect(await admits("site-clients", client)).toBe(true);
  });

  it("refuses the same user on a session or on the MCP channel", async () => {
    const { _strategy: _apiKey, ...session } = client;
    expect(await admits("site-clients", session)).toBe(false);
    expect(await admits("site-clients", { ...client, _strategy: "local-jwt" })).toBe(false);
    expect(await admits("site-clients", { ...client, _strategy: "mcp-api-key" })).toBe(false);
  });

  it("refuses an API key of another collection", async () => {
    expect(await admits("site-clients", { ...client, collection: "customers" })).toBe(false);
  });

  it("refuses an API key of the admin user collection, even when it names that collection", async () => {
    expect(await admits("users", { ...client, collection: "users" })).toBe(false);
  });

  it("refuses every method but GET, and a Local API call without one", async () => {
    for (const method of ["POST", "PATCH", "PUT", "DELETE"]) {
      expect(await admits("site-clients", client, method)).toBe(false);
    }
    expect(
      await serviceKey("site-clients", { maxDepth: 3 })({ req: requestOf(client, undefined) })
    ).toBe(false);
  });

  it("refuses a depth above maxDepth, in the query or in the body of a GET override", async () => {
    const admitsDepth = async (maxDepth: number, depth: { query?: unknown; body?: unknown }) =>
      await serviceKey("site-clients", { maxDepth })({ req: requestOf(client, "GET", depth) });

    expect(await admitsDepth(3, { query: "3" })).toBe(true);
    expect(await admitsDepth(3, { query: 3 })).toBe(true);
    for (const depth of ["4", 4, "1e999", "10"]) {
      expect(await admitsDepth(3, { query: depth })).toBe(false);
      expect(await admitsDepth(3, { body: depth })).toBe(false);
      expect(await admitsDepth(3, { query: "0", body: depth })).toBe(false);
    }
  });

  it("counts a missing depth as Payload's default depth", async () => {
    expect(
      await serviceKey("site-clients", { maxDepth: 2 })({ req: requestOf(client, "GET") })
    ).toBe(true);
    expect(
      await serviceKey("site-clients", { maxDepth: 1 })({ req: requestOf(client, "GET") })
    ).toBe(false);
  });

  it("refuses a depth that is not a plain whole number, which Payload could read as a larger one", async () => {
    const key = serviceKey("site-clients", { maxDepth: 3 });
    for (const depth of [
      "9e-7",
      "0.0000009",
      9e-7,
      "",
      " ",
      " 1",
      "1.0",
      "-1",
      -1,
      "0x1",
      "deep",
      ["1"],
      { x: 1 },
      null,
      true,
    ]) {
      expect(await key({ req: requestOf(client, "GET", { query: depth }) }), String(depth)).toBe(
        false
      );
      expect(await key({ req: requestOf(client, "GET", { body: depth }) }), String(depth)).toBe(
        false
      );
    }
  });

  it("refuses a depth repeated in the URL, and one the parsed query dropped", async () => {
    const key = serviceKey("site-clients", { maxDepth: 3 });
    expect(await key({ req: requestOf(client, "GET", { url: "depth=1", query: "1" }) })).toBe(true);
    expect(
      await key({ req: requestOf(client, "GET", { url: "depth=9&depth=1", query: ["9", "1"] }) })
    ).toBe(false);
    expect(await key({ req: requestOf(client, "GET", { url: "depth=1&depth=1" }) })).toBe(false);
    expect(await key({ req: requestOf(client, "GET", { url: "depth=9" }) })).toBe(false);
  });

  it("refuses to build a key without a whole maxDepth", () => {
    for (const maxDepth of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => serviceKey("site-clients", { maxDepth })).toThrow("needs maxDepth");
    }
  });
});
