import { type CollectionSlug, handleEndpoints, type Payload } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootDevAppPayload } from "../audit-log/bootAuditPayload";

// The ab plugin's MCP tool and skill, registered by the guard into apps/dev's mcpPlugin,
// driven through /api/mcp with API keys as an MCP client would.

const TOOLS = { getSkill: true, abCreateVariant: true };

let ctx: { payload: Payload; cleanup: () => Promise<void> };
let payload: Payload;
let pageId: number | string;
const keys: Record<string, string> = {};

const createKey = async (name: string, roles: ("admin" | "editor")[], tools = TOOLS) => {
  const user = await payload.create({
    collection: "users",
    data: { email: `${name}@mcp.local`, password: "mcp-password-1", roles },
    overrideAccess: true,
  });
  const apiKey = `key-${name}-${"x".repeat(24)}`;
  await payload.create({
    collection: "payload-mcp-api-keys" as CollectionSlug,
    data: {
      user: user.id,
      label: name,
      enableAPIKey: true,
      apiKey,
      "payload-mcp-tool": tools,
    } as never,
    overrideAccess: true,
  });
  keys[name] = apiKey;
};

let rpcId = 0;
const rpc = async (key: string, method: string, params: Record<string, unknown> = {}) => {
  rpcId += 1;
  const response = await handleEndpoints({
    config: payload.config,
    request: new Request("http://localhost/api/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: rpcId, method, params }),
    }),
  });
  const text = await response.text();
  const data = text.includes("data: ")
    ? text
        .split("\n")
        .filter((line) => line.startsWith("data: "))
        .map((line) => line.slice(6))
        .at(-1)
    : text;
  return JSON.parse(data ?? "null");
};

const call = async (key: string, name: string, args: Record<string, unknown>) => {
  const { result } = await rpc(key, "tools/call", { name, arguments: args });
  return result as { content: { text: string }[]; isError?: boolean };
};

beforeAll(async () => {
  ctx = await bootDevAppPayload();
  payload = ctx.payload;
  pageId = (
    await payload.create({
      collection: "pages",
      data: { title: "About", slug: "about", _status: "published" },
      overrideAccess: true,
    })
  ).id;
  await createKey("editor", ["editor"]);
  await createKey("norole", []);
  await createKey("off", ["editor"], { getSkill: false, abCreateVariant: false });
});

afterAll(async () => {
  await ctx?.cleanup();
});

describe("ab over MCP", () => {
  it("announces the skill in the server instructions and lists the tools", async () => {
    const init = await rpc(keys.editor!, "initialize", {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "int-test", version: "1" },
    });
    expect(init.result.instructions).toContain("call getSkill");
    expect(init.result.instructions).toContain("- ab: A/B tests of pages");
    const { result } = await rpc(keys.editor!, "tools/list");
    const names = (result.tools as { name: string }[]).map((tool) => tool.name);
    expect(names).toEqual(expect.arrayContaining(["getSkill", "ab_createVariant"]));
  });

  it("getSkill returns the ab skill", async () => {
    const result = await call(keys.editor!, "getSkill", { name: "ab" });
    expect(result.content[0]?.text).toContain("ab_createVariant");
  });

  it("creates a variant for a user with the capability", async () => {
    const result = await call(keys.editor!, "ab_createVariant", {
      collection: "pages",
      id: pageId,
    });
    expect(result.isError).toBeUndefined();
    const variant = JSON.parse(result.content[0]!.text) as { id: number; slug: string };
    expect(variant.slug).toMatch(/^about--/u);
    const stored = await payload.findByID({
      collection: "pages",
      id: variant.id,
      draft: true,
      depth: 0,
    });
    expect(stored._abVariantOf).toBe(pageId);
  });

  it("refuses a user without the capability", async () => {
    const result = await call(keys.norole!, "ab_createVariant", {
      collection: "pages",
      id: pageId,
    });
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0]!.text)).toEqual({ error: "Forbidden" });
  });

  it("refuses a collection the plugin is not configured for", async () => {
    const result = await call(keys.editor!, "ab_createVariant", {
      collection: "users",
      id: pageId,
    });
    expect(result.isError).toBe(true);
  });

  it("hides the tools from a key that has them switched off", async () => {
    const { result } = await rpc(keys.off!, "tools/list");
    const names = ((result?.tools ?? []) as { name: string }[]).map((tool) => tool.name);
    expect(names).not.toContain("ab_createVariant");
    expect(names).not.toContain("getSkill");
  });
});
