import type { Payload } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createMcpClient } from "../mcpClient";
import { bootDevAppPayload } from "./bootAuditPayload";

const TOOLS = { getSkill: true, auditLogQueryEvents: true };

interface QueryResult {
  nextCursor?: string;
  events: { id: number | string; action: string; target: { slug: string; label: string } }[];
}

let ctx: { payload: Payload; cleanup: () => Promise<void> };
let mcp: ReturnType<typeof createMcpClient>;
const keys: Record<string, string> = {};

const query = async (key: string, args: Record<string, unknown>) => {
  const result = await mcp.call(key, "audit-log_queryEvents", args);
  return {
    result,
    data: result.isError ? undefined : (JSON.parse(result.content[0]!.text) as QueryResult),
  };
};

beforeAll(async () => {
  ctx = await bootDevAppPayload();
  mcp = createMcpClient(ctx.payload);
  await ctx.payload.create({
    collection: "pages",
    data: { title: "Pricing", slug: "pricing", _status: "published" },
    overrideAccess: true,
  });
  keys.admin = await mcp.createKey("admin", ["admin"], TOOLS);
  keys.editor = await mcp.createKey("editor", ["editor"], TOOLS);
  keys.off = await mcp.createKey("off", ["admin"], { getSkill: false, auditLogQueryEvents: false });
});

afterAll(async () => {
  await ctx?.cleanup();
});

describe("audit-log over MCP", () => {
  it("announces the skill and lists the tool", async () => {
    expect(await mcp.instructions(keys.admin!)).toContain("- audit-log: Audit log");
    expect(await mcp.toolNames(keys.admin!)).toContain("audit-log_queryEvents");
    const skill = await mcp.call(keys.admin!, "getSkill", { name: "audit-log" });
    expect(skill.content[0]?.text).toContain("audit-log_queryEvents");
  });

  it("returns events filtered by collection and action, fenced and capped", async () => {
    const { data } = await query(keys.admin!, {
      collection: "pages",
      action: "doc.create",
      limit: 1,
    });
    expect(data?.events).toHaveLength(1);
    expect(data?.events[0]?.target.slug).toBe("pages");
    expect(data?.events[0]?.target.label).toBe("<untrusted>Pricing</untrusted>");
  });

  it("pages through events with the cursor without repeating one", async () => {
    const first = await query(keys.admin!, { limit: 1 });
    expect(first.data?.nextCursor).toEqual(expect.any(String));
    const second = await query(keys.admin!, { limit: 1, cursor: first.data?.nextCursor });
    expect(second.data?.events).toHaveLength(1);
    expect(second.data?.events[0]?.id).not.toEqual(first.data?.events[0]?.id);
  });

  it("audits the MCP API keys", async () => {
    const { data } = await query(keys.admin!, {
      collection: "payload-mcp-api-keys",
      action: "doc.create",
    });
    expect(data?.events.length).toBeGreaterThanOrEqual(3);
  });

  it("rejects a range over 31 days and an oversized limit", async () => {
    const range = await query(keys.admin!, {
      from: "2020-01-01T00:00:00Z",
      to: "2020-03-01T00:00:00Z",
    });
    expect(range.result.isError).toBe(true);
    expect(range.result.content[0]!.text).toContain("at most 31 days");
    const limit = await query(keys.admin!, { limit: 5000 });
    expect(limit.result.isError).toBe(true);
  });

  it("refuses a user without the capability", async () => {
    const { result } = await query(keys.editor!, {});
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0]!.text)).toEqual({ error: "Forbidden" });
  });

  it("hides the tool from a key that has it switched off", async () => {
    expect(await mcp.toolNames(keys.off!)).not.toContain("audit-log_queryEvents");
  });
});
