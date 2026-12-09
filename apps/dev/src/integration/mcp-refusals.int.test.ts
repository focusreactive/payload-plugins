import type { CollectionSlug, Payload } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootDevAppPayload } from "./audit-log/bootAuditPayload";
import { createMcpClient } from "./mcpClient";

type Refused = "none" | "editor";

const DOCUMENT = { collection: "pages", id: 1 };
const RANGE = { dateRange: { preset: "last-7d" } };
const TRANSLATION = { collection_slug: "pages", source_lng: "en", target_lng: ["de"] };

const ANALYTICS = "viewAnalytics";
const AB_RESULTS = "viewAbResults";

const REFUSALS: [
  tool: string,
  capability: string,
  refused: Refused,
  args: Record<string, unknown>,
][] = [
  ["ab_createVariant", "createVariant", "none", DOCUMENT],
  ["ab_getTest", "createVariant", "none", DOCUMENT],
  ["ab_splitTraffic", "splitTraffic", "editor", { ...DOCUMENT, split: { "2": 10 } }],
  ["comments-plugin_listComments", "view", "none", {}],
  ["comments-plugin_unreadMentions", "view", "none", {}],
  ["comments-plugin_addComment", "comment", "none", { text: "hello" }],
  ["comments-plugin_resolveComment", "resolve", "none", { id: 1, resolved: true }],
  ["comments-plugin_deleteComment", "moderate", "editor", { id: 1 }],
  ["comments-plugin_mentionableUsers", "comment", "none", {}],
  [
    "translator_translateInBulk",
    "translateInBulk",
    "none",
    { ...TRANSLATION, collection_ids: [1] },
  ],
  ["translator_translateAndPublish", "publish", "none", { ...TRANSLATION, collection_ids: [1] }],
  ["translator_cancelCollectionJobs", "translateInBulk", "none", { collection_slug: "pages" }],
  ["analytics_getKpis", ANALYTICS, "none", RANGE],
  ["analytics_getLeadActions", ANALYTICS, "none", RANGE],
  ["analytics_getJourneys", ANALYTICS, "none", RANGE],
  ["analytics_getTop", ANALYTICS, "none", { ...RANGE, by: "pages" }],
  ["analytics_getAbKpis", AB_RESULTS, "none", RANGE],
  ["analytics_listAbExperiments", AB_RESULTS, "none", RANGE],
  [
    "analytics_getAbExperiment",
    AB_RESULTS,
    "none",
    { ...RANGE, manifestKey: "/page", panel: "outcome" },
  ],
  ["analytics_listSessions", "viewSessions", "editor", RANGE],
  ["analytics_getSession", "viewSessions", "editor", { ...RANGE, sessionId: "session-1" }],
  ["seo_generate", "generate", "none", { kind: "title", collection: "pages" }],
  ["audit-log_queryEvents", "export", "editor", {}],
];

const STAFF_ONLY = [
  "translator_translateDocument",
  "translator_getDocumentStatus",
  "translator_getCollectionStatus",
  "translator_getStaleness",
  "translator_dismissStaleness",
  "translator_runJob",
  "translator_cancelJobs",
];

const isPluginTool = (name: string) => name.includes("_") && !name.startsWith("workflows_");

let ctx: { payload: Payload; cleanup: () => Promise<void> };
let mcp: ReturnType<typeof createMcpClient>;
const keys: Record<string, string> = {};

const findToolGroup = (fields: any[]): any[] =>
  fields.flatMap((field) =>
    field.name === "payload-mcp-tool"
      ? [field]
      : findToolGroup([
          ...(field.fields ?? []),
          ...(field.tabs ?? []).flatMap((tab: any) => tab.fields),
        ])
  );

const allSwitches = (payload: Payload) => {
  const { fields } = payload.collections["payload-mcp-api-keys" as CollectionSlug].config;
  const [group] = findToolGroup(fields as any[]);
  return Object.fromEntries(group.fields.map((field: { name: string }) => [field.name, true]));
};

beforeAll(async () => {
  Object.assign(process.env, {
    GA4_MEASUREMENT_ID: "G-TEST12345",
    GA4_PROPERTY_ID: "123456789",
    GA4_CLIENT_EMAIL: "test@example.iam.gserviceaccount.com",
    GA4_PRIVATE_KEY: "test-private-key",
    OPENAI_API_KEY: "sk-test-not-a-real-key",
  });
  ctx = await bootDevAppPayload();
  mcp = createMcpClient(ctx.payload);
  const switches = allSwitches(ctx.payload);
  keys.admin = await mcp.createKey("admin", ["admin"], switches);
  keys.editor = await mcp.createKey("editor", ["editor"], switches);
  keys.none = await mcp.createKey("none", [], switches);
});

afterAll(async () => {
  await ctx?.cleanup();
  delete process.env.OPENAI_API_KEY;
});

describe("plugin MCP tools refuse a user without the capability", () => {
  it("covers every plugin tool the server lists", async () => {
    const listed = (await mcp.toolNames(keys.admin!)).filter(isPluginTool).sort();
    const covered = [...REFUSALS.map(([tool]) => tool), ...STAFF_ONLY].sort();
    expect(covered).toEqual(listed);
  });

  it.each(REFUSALS)("%s needs %s and refuses %s", async (tool, _capability, refused, args) => {
    const result = await mcp.call(keys[refused]!, tool, args);
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0]!.text)).toEqual({ error: "Forbidden" });
  });
});
