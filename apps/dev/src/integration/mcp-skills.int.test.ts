import type { Payload } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootDevAppPayload } from "./audit-log/bootAuditPayload";
import { createMcpClient } from "./mcpClient";

const SKILLS = [
  { name: "presets-plugin", mentions: "findPresets" },
  { name: "scheduled-publish", mentions: "Schedule Publish" },
  { name: "workflows", mentions: "workflows_fire_action" },
];

let ctx: { payload: Payload; cleanup: () => Promise<void> };
let mcp: ReturnType<typeof createMcpClient>;
let key: string;

beforeAll(async () => {
  ctx = await bootDevAppPayload();
  mcp = createMcpClient(ctx.payload);
  key = await mcp.createKey("skills", ["editor"], { getSkill: true });
});

afterAll(async () => {
  await ctx?.cleanup();
});

describe("skill-only plugins over MCP", () => {
  it("lists each skill in the server instructions", async () => {
    const instructions = await mcp.instructions(key);
    expect(instructions).toContain("call getSkill");
    for (const { name } of SKILLS) {
      expect(instructions).toContain(`- ${name}: `);
    }
  });

  it.each(SKILLS)("getSkill returns the $name skill", async ({ name, mentions }) => {
    const result = await mcp.call(key, "getSkill", { name });
    expect(result.isError).toBeUndefined();
    expect(result.content[0]?.text).toContain(mentions);
  });

  it("answers an unknown skill with the list of skills", async () => {
    const result = await mcp.call(key, "getSkill", { name: "nope" });
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("workflows");
  });
});
