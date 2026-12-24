import type { PayloadRequest } from "payload";
import { describe, expect, it } from "vitest";

import { gate, panelUser, principalOf } from "../../src";

const requestOf = (user: object | null, admin?: (args: { req: PayloadRequest }) => unknown) =>
  ({
    user,
    payload: {
      config: { admin: { user: "users" } },
      collections: {
        users: { config: { access: { admin } } },
        customers: { config: { access: {} } },
      },
    },
  }) as unknown as PayloadRequest;

const editor = { id: 1, collection: "users" };

describe("principalOf", () => {
  it("returns anonymous without a user", async () => {
    expect(await principalOf(requestOf(null))).toEqual({ kind: "anonymous", channel: "none" });
  });

  it("returns foreign for a user of another auth collection", async () => {
    const customer = { id: 1, collection: "customers" };
    expect(await principalOf(requestOf(customer))).toMatchObject({
      kind: "foreign",
      user: customer,
    });
  });

  it("returns panel for the admin user collection when access.admin is absent or strictly true", async () => {
    expect((await principalOf(requestOf(editor))).kind).toBe("panel");
    expect((await principalOf(requestOf(editor, () => true))).kind).toBe("panel");
    expect((await principalOf(requestOf(editor, () => false))).kind).toBe("foreign");
    expect((await principalOf(requestOf(editor, () => "yes"))).kind).toBe("foreign");
  });

  it("reads the channel from the auth strategy", async () => {
    const channelOf = async (strategy?: string) =>
      (await principalOf(requestOf({ ...editor, _strategy: strategy }))).channel;
    expect(await channelOf("local-jwt")).toBe("session");
    expect(await channelOf()).toBe("session");
    expect(await channelOf("api-key")).toBe("api-key");
    expect(await channelOf("mcp-api-key")).toBe("mcp");
  });

  it("resolves access.admin once per request and user", async () => {
    let calls = 0;
    const req = requestOf(editor, () => {
      calls += 1;
      return true;
    });
    await principalOf(req);
    await principalOf(req);
    expect(calls).toBe(1);
  });

  it("answers concurrent calls for one request while access.admin is still resolving", async () => {
    const req = requestOf(editor, async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return true;
    });
    const kinds = await Promise.all([principalOf(req), panelUser({ req }), principalOf(req)]);
    expect(kinds.map((result) => (typeof result === "boolean" ? result : result.kind))).toEqual([
      "panel",
      true,
      "panel",
    ]);
  });

  it("refuses an access.admin that depends on the principal itself", async () => {
    const req = requestOf(editor, ({ req: inner }) => panelUser({ req: inner }));
    await expect(principalOf(req)).rejects.toThrow(/cannot depend on panelUser/u);
  });

  it("backs the panelUser gate", async () => {
    expect(await panelUser({ req: requestOf(editor) })).toBe(true);
    expect(await panelUser({ req: requestOf({ id: 2, collection: "customers" }) })).toBe(false);
    expect(await panelUser({ req: requestOf(null) })).toBe(false);
    const viewerOnly = gate(({ req }) => (req.user as { id?: number } | null)?.id === 1);
    expect(await viewerOnly({ req: requestOf(editor) })).toBe(true);
  });
});
