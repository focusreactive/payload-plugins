import type { Payload } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootDevAppPayload } from "../audit-log/bootAuditPayload";
import { createMcpClient } from "../mcpClient";

const TOOLS = { getSkill: true, abCreateVariant: true, abGetTest: true, abSplitTraffic: true };

let ctx: { payload: Payload; cleanup: () => Promise<void> };
let payload: Payload;
let mcp: ReturnType<typeof createMcpClient>;
let pageId: number | string;
const keys: Record<string, string> = {};

beforeAll(async () => {
  ctx = await bootDevAppPayload();
  payload = ctx.payload;
  mcp = createMcpClient(payload);
  pageId = (
    await payload.create({
      collection: "pages",
      data: { title: "About", slug: "about", _status: "published" },
      overrideAccess: true,
    })
  ).id;
  keys.editor = await mcp.createKey("editor", ["editor"], TOOLS);
  keys.admin = await mcp.createKey("admin", ["admin"], TOOLS);
  keys.norole = await mcp.createKey("norole", [], TOOLS);
  keys.off = await mcp.createKey("off", ["editor"], {
    getSkill: false,
    abCreateVariant: false,
    abGetTest: false,
    abSplitTraffic: false,
  });
});

afterAll(async () => {
  await ctx?.cleanup();
});

describe("ab over MCP", () => {
  it("announces the skill in the server instructions and lists the tools", async () => {
    const instructions = await mcp.instructions(keys.editor!);
    expect(instructions).toContain("call getSkill");
    expect(instructions).toContain("- ab: A/B tests of pages");
    expect(await mcp.toolNames(keys.editor!)).toEqual(
      expect.arrayContaining(["getSkill", "ab_createVariant"])
    );
  });

  it("getSkill returns the ab skill", async () => {
    const result = await mcp.call(keys.editor!, "getSkill", { name: "ab" });
    expect(result.content[0]?.text).toContain("ab_createVariant");
  });

  it("creates a variant for a user with the capability", async () => {
    const result = await mcp.call(keys.editor!, "ab_createVariant", {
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

  it("reads a test and splits its traffic as a draft", async () => {
    const parse = (text: string) =>
      JSON.parse(text) as {
        originalPercentage: number;
        variants: { id: number; passPercentage: number }[];
      };
    const first = parse(
      (await mcp.call(keys.editor!, "ab_getTest", { collection: "pages", id: pageId })).content[0]!
        .text
    );
    const second = (
      JSON.parse(
        (await mcp.call(keys.editor!, "ab_createVariant", { collection: "pages", id: pageId }))
          .content[0]!.text
      ) as { id: number }
    ).id;
    const variantId = first.variants[0]!.id;
    const split = await mcp.call(keys.admin!, "ab_splitTraffic", {
      collection: "pages",
      id: pageId,
      split: { [variantId]: 40, [second]: 30 },
    });
    expect(split.isError).toBeUndefined();
    const after = parse(split.content[0]!.text);
    expect(after.originalPercentage).toBe(30);
    expect(after.variants.map((variant) => variant.passPercentage).sort()).toEqual([30, 40]);

    const tooMuch = await mcp.call(keys.admin!, "ab_splitTraffic", {
      collection: "pages",
      id: pageId,
      split: { [variantId]: 70 },
    });
    expect(tooMuch.isError).toBe(true);
    expect(tooMuch.content[0]!.text).toContain("cannot exceed 99%");

    const refused = await mcp.call(keys.editor!, "ab_splitTraffic", {
      collection: "pages",
      id: pageId,
      split: { [variantId]: 10 },
    });
    expect(JSON.parse(refused.content[0]!.text)).toEqual({ error: "Forbidden" });
  });

  it("refuses a user without the capability", async () => {
    const result = await mcp.call(keys.norole!, "ab_createVariant", {
      collection: "pages",
      id: pageId,
    });
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0]!.text)).toEqual({ error: "Forbidden" });
  });

  it("refuses a collection the plugin is not configured for", async () => {
    const result = await mcp.call(keys.editor!, "ab_createVariant", {
      collection: "users",
      id: pageId,
    });
    expect(result.isError).toBe(true);
  });

  it("hides the tools from a key that has them switched off", async () => {
    const names = await mcp.toolNames(keys.off!);
    expect(names).not.toContain("ab_createVariant");
    expect(names).not.toContain("ab_getTest");
    expect(names).not.toContain("ab_splitTraffic");
    expect(names).not.toContain("getSkill");
  });
});
