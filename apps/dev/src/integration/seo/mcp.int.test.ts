import { UNTRUSTED_NOTICE } from "@focus-reactive/payload-plugin-guard";
import type { Payload } from "payload";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { bootDevAppPayload } from "../audit-log/bootAuditPayload";
import { createMcpClient } from "../mcpClient";

vi.mock("node:dns/promises", () => ({
  lookup: async () => [{ address: "93.184.215.14", family: 4 }],
}));

const TOOLS = { getSkill: true, seoGenerate: true };
const PROVIDER_ANSWER = Response.json({ choices: [{ message: { content: '"Generated title"' } }] });

const provider = vi.fn(async (input: string | URL | Request) => {
  if (!String(input).startsWith("https://api.openai.com/")) {
    throw new Error(`unexpected request to ${String(input)}`);
  }
  return PROVIDER_ANSWER.clone();
});

let ctx: { payload: Payload; cleanup: () => Promise<void> };
let mcp: ReturnType<typeof createMcpClient>;
const keys: Record<string, string> = {};

beforeAll(async () => {
  vi.stubGlobal("fetch", provider);
  process.env.OPENAI_API_KEY = "sk-test-not-a-real-key";
  ctx = await bootDevAppPayload();
  mcp = createMcpClient(ctx.payload);
  keys.editor = await mcp.createKey("editor", ["editor"], TOOLS);
  keys.norole = await mcp.createKey("norole", [], TOOLS);
  keys.off = await mcp.createKey("off", ["editor"], { getSkill: false, seoGenerate: false });
});

afterAll(async () => {
  await ctx?.cleanup();
  vi.unstubAllGlobals();
  delete process.env.OPENAI_API_KEY;
});

describe("seo over MCP", () => {
  it("announces the skill in the server instructions and lists the tools", async () => {
    const instructions = await mcp.instructions(keys.editor!);
    expect(instructions).toContain("call getSkill");
    expect(instructions).toContain("- seo: SEO of documents");
    const names = await mcp.toolNames(keys.editor!);
    expect(names).toEqual(expect.arrayContaining(["getSkill", "seo_generate"]));
    expect(names).not.toContain("seo_getKeyphrases");
  });

  it("getSkill returns the seo skill", async () => {
    const result = await mcp.call(keys.editor!, "getSkill", { name: "seo" });
    expect(result.content[0]?.text).toContain("seo_generate");
    expect(result.content[0]?.text).toContain("costs money");
  });

  it("generates text for a user with the capability and saves nothing", async () => {
    provider.mockClear();
    const result = await mcp.call(keys.editor!, "seo_generate", {
      kind: "title",
      collection: "pages",
      contentHtml: "<h1>About us</h1>",
    });
    expect(result.isError).toBeUndefined();
    expect(JSON.parse(result.content[0]!.text)).toEqual({
      text: "<untrusted>Generated title</untrusted>",
      field: "seoTitle",
      untrustedText: UNTRUSTED_NOTICE,
    });
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it("refuses a user without the capability, before any provider call", async () => {
    provider.mockClear();
    const result = await mcp.call(keys.norole!, "seo_generate", {
      kind: "title",
      collection: "pages",
      contentHtml: "<h1>About us</h1>",
    });
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0]!.text)).toEqual({ error: "Forbidden" });
    expect(provider).not.toHaveBeenCalled();
  });

  it("refuses a collection the plugin is not configured for", async () => {
    const result = await mcp.call(keys.editor!, "seo_generate", {
      kind: "title",
      collection: "users",
      contentHtml: "<h1>About us</h1>",
    });
    expect(result.isError).toBe(true);
  });

  it("hides the tools from a key that has them switched off", async () => {
    const names = await mcp.toolNames(keys.off!);
    expect(names).not.toContain("seo_generate");
    expect(names).not.toContain("getSkill");
  });
});
