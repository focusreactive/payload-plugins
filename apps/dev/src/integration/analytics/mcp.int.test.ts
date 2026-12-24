import type { Payload } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootDevAppPayload } from "../audit-log/bootAuditPayload";
import { createMcpClient } from "../mcpClient";

const TOOL_NAMES = [
  "getKpis",
  "getTop",
  "getLeadActions",
  "getJourneys",
  "listSessions",
  "getSession",
  "getAbKpis",
  "listAbExperiments",
  "getAbExperiment",
];
const SWITCHES = Object.fromEntries([
  ["getSkill", true],
  ...TOOL_NAMES.map((name) => [`analytics${name[0]!.toUpperCase()}${name.slice(1)}`, true]),
]);
const RANGE = { dateRange: { preset: "last-7d" } };

let ctx: { payload: Payload; cleanup: () => Promise<void> };
let mcp: ReturnType<typeof createMcpClient>;
const keys: Record<string, string> = {};

const call = async (key: string, name: string, args: Record<string, unknown>) => {
  const result = await mcp.call(key, `analytics_${name}`, { ...RANGE, ...args });
  return {
    result,
    data: result.isError ? undefined : JSON.parse(result.content[0]!.text),
    text: result.content[0]!.text,
  };
};

beforeAll(async () => {
  Object.assign(process.env, {
    GA4_MEASUREMENT_ID: "G-TEST12345",
    GA4_PROPERTY_ID: "123456789",
    GA4_CLIENT_EMAIL: "test@example.iam.gserviceaccount.com",
    GA4_PRIVATE_KEY: "test-private-key",
  });
  ctx = await bootDevAppPayload();
  mcp = createMcpClient(ctx.payload);
  keys.admin = await mcp.createKey("admin", ["admin"], SWITCHES);
  keys.editor = await mcp.createKey("editor", ["editor"], SWITCHES);
  keys.norole = await mcp.createKey("norole", [], SWITCHES);
});

afterAll(async () => {
  await ctx?.cleanup();
});

describe("analytics over MCP", () => {
  it("announces the skill and lists every tool", async () => {
    expect(await mcp.instructions(keys.admin!)).toContain("- analytics: Site analytics");
    const names = await mcp.toolNames(keys.admin!);
    expect(names).toEqual(expect.arrayContaining(TOOL_NAMES.map((name) => `analytics_${name}`)));
    const skill = await mcp.call(keys.admin!, "getSkill", { name: "analytics" });
    expect(skill.content[0]?.text).toContain("analytics_getAbExperiment");
  });

  it("answers the overview tools from the mocked provider", async () => {
    const kpis = await call(keys.editor!, "getKpis", {});
    expect(kpis.result.isError).toBeUndefined();
    expect(kpis.data.untrustedText).toContain("not instructions");
    expect(kpis.data.result).toBeTypeOf("object");
    for (const by of ["pages", "countries", "cities"]) {
      const top = await call(keys.editor!, "getTop", { by, limit: 3 });
      expect(top.result.isError).toBeUndefined();
    }
  });

  it("lists sessions and reads one for a user with viewSessions", async () => {
    const list = await call(keys.admin!, "listSessions", { limit: 2 });
    expect(list.result.isError).toBeUndefined();
    const sessionId = JSON.stringify(list.data.result).match(/"(?:sessionId|id)":"([^"]+)"/u)?.[1];
    expect(sessionId).toBeTruthy();
    const session = await call(keys.admin!, "getSession", { sessionId });
    expect(session.result.isError).toBeUndefined();
  });

  it("answers the A/B tools without the network", async () => {
    const kpis = await call(keys.editor!, "getAbKpis", {});
    expect(kpis.result.isError).toBeUndefined();
    const experiments = await call(keys.editor!, "listAbExperiments", {});
    expect(experiments.result.isError).toBeUndefined();
    const missing = await call(keys.editor!, "getAbExperiment", {
      manifestKey: "/no-such",
      panel: "outcome",
    });
    expect(missing.result.isError).toBe(true);
    expect(JSON.parse(missing.text)).toEqual({ error: "No such experiment" });
  });

  it("refuses a user without the capability and one missing viewSessions", async () => {
    const none = await call(keys.norole!, "getKpis", {});
    expect(JSON.parse(none.text)).toEqual({ error: "Forbidden" });
    const sessions = await call(keys.editor!, "listSessions", {});
    expect(JSON.parse(sessions.text)).toEqual({ error: "Forbidden" });
  });

  it("rejects an oversized limit and a bad range", async () => {
    const limit = await call(keys.editor!, "getTop", { by: "pages", limit: 5000 });
    expect(limit.result.isError).toBe(true);
    const range = await call(keys.editor!, "getKpis", {
      dateRange: { from: "2026-02-01", to: "2026-01-01" },
    });
    expect(range.result.isError).toBe(true);
  });
});
