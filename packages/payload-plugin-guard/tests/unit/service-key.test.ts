import type { PayloadRequest } from "payload";
import { describe, expect, it } from "vitest";

import { serviceKey } from "../../src";

const requestOf = (user: object, method: string | undefined) =>
  ({
    user,
    method,
    payload: {
      config: { admin: { user: "users" } },
      collections: { users: { config: { access: {} } } },
    },
  }) as unknown as PayloadRequest;

const admits = async (collection: string, user: object, method: string | undefined = "GET") =>
  await serviceKey(collection)({ req: requestOf(user, method) });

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
    expect(await serviceKey("site-clients")({ req: requestOf(client, undefined) })).toBe(false);
  });
});
