import type { Payload } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootDevAppPayload } from "../audit-log/bootAuditPayload";
import { createMcpClient } from "../mcpClient";

const NAMES = [
  "translateDocument",
  "translateInBulk",
  "translateAndPublish",
  "getDocumentStatus",
  "getCollectionStatus",
  "getStaleness",
  "dismissStaleness",
  "runJob",
  "cancelJobs",
  "cancelCollectionJobs",
];
const TOOLS = Object.fromEntries([
  ["getSkill", true],
  ...NAMES.map((name) => [`translator${name[0]!.toUpperCase()}${name.slice(1)}`, true]),
]);

let ctx: { payload: Payload; cleanup: () => Promise<void> };
let payload: Payload;
let mcp: ReturnType<typeof createMcpClient>;
let pageIds: (number | string)[];
const keys: Record<string, string> = {};

const json = (answer: { content: { text: string }[] }) => JSON.parse(answer.content[0]!.text);

const queue = async (key: string, ids: (number | string)[]) =>
  json(
    await mcp.call(key, "translator_translateInBulk", {
      collection_slug: "pages",
      collection_ids: ids,
      source_lng: "en",
      target_lng: ["de"],
    })
  );

beforeAll(async () => {
  ctx = await bootDevAppPayload();
  payload = ctx.payload;
  mcp = createMcpClient(payload);
  pageIds = [];
  for (const title of ["About", "Pricing", "Contact"]) {
    const page = await payload.create({
      collection: "pages",
      data: { title, slug: title.toLowerCase(), _status: "published" },
      overrideAccess: true,
    });
    pageIds.push(page.id);
  }
  keys.editor = await mcp.createKey("editor", ["editor"], TOOLS);
  keys.admin = await mcp.createKey("admin", ["admin"], TOOLS);
  keys.norole = await mcp.createKey("norole", [], TOOLS);
  keys.off = await mcp.createKey("off", ["editor"], { getSkill: false, translatorRunJob: false });
});

afterAll(async () => {
  await ctx?.cleanup();
});

describe("translator over MCP", () => {
  it("announces the skill and lists every tool", async () => {
    expect(await mcp.instructions(keys.editor!)).toContain("- translator: Machine translation");
    expect(await mcp.toolNames(keys.editor!)).toEqual(
      expect.arrayContaining(NAMES.map((name) => `translator_${name}`))
    );
    const skill = await mcp.call(keys.editor!, "getSkill", { name: "translator" });
    expect(skill.content[0]?.text).toContain("translator_translateDocument");
  });

  it("translates a document: queue, status, run", async () => {
    const queued = json(
      await mcp.call(keys.editor!, "translator_translateDocument", {
        collection_slug: "pages",
        collection_id: pageIds[0],
        source_lng: "en",
        target_lng: ["de"],
      })
    );
    expect(queued).toMatchObject({ success: true, queued: 1, documents: 1 });

    const status = json(
      await mcp.call(keys.editor!, "translator_getDocumentStatus", {
        collection_slug: "pages",
        collection_id: pageIds[0],
      })
    ) as { id: string; status: string; input: { target_lng: string } }[];
    expect(status).toHaveLength(1);
    expect(status[0]).toMatchObject({ status: "pending", input: { target_lng: "de" } });

    const ran = await mcp.call(keys.editor!, "translator_runJob", { id: status[0]!.id });
    expect(ran.isError).toBeUndefined();
    const german = await payload.findByID({
      collection: "pages",
      id: pageIds[0]!,
      locale: "de",
      draft: true,
      depth: 0,
    });
    expect(german.title).toBe("de:About");
  });

  it("reads staleness", async () => {
    const stale = json(
      await mcp.call(keys.editor!, "translator_getStaleness", {
        collection_slug: "pages",
        collection_id: pageIds[0],
      })
    );
    expect(stale).toHaveProperty("locales");
  });

  it("queues in bulk, lists the collection and cancels it", async () => {
    const queued = await queue(keys.editor!, [pageIds[1]!, pageIds[2]!]);
    expect(queued).toMatchObject({ queued: 2, documents: 2 });
    const status = json(
      await mcp.call(keys.editor!, "translator_getCollectionStatus", { collection_slug: "pages" })
    );
    expect(status.docs.length).toBeGreaterThanOrEqual(2);
    const cancelled = json(
      await mcp.call(keys.editor!, "translator_cancelCollectionJobs", { collection_slug: "pages" })
    );
    expect(cancelled.cancelled).toBeGreaterThanOrEqual(2);
  });

  it("queues a translation that publishes", async () => {
    const queued = json(
      await mcp.call(keys.editor!, "translator_translateAndPublish", {
        collection_slug: "pages",
        collection_ids: [pageIds[1]],
        source_lng: "en",
        target_lng: ["fr"],
      })
    );
    expect(queued).toMatchObject({ success: true, queued: 1 });
  });

  it("lets only the owner or a job manager cancel a job", async () => {
    const queued = await queue(keys.editor!, [pageIds[2]!]);
    const handle = queued.assignments[0].handle as string;
    const refused = await mcp.call(keys.norole!, "translator_cancelJobs", { ids: [handle] });
    expect(refused.isError).toBe(true);
    expect(json(refused)).toEqual({ error: "Forbidden" });
    const done = await mcp.call(keys.admin!, "translator_cancelJobs", { ids: [handle] });
    expect(done.isError).toBeUndefined();
  });

  it("refuses a user without the capability", async () => {
    const result = await mcp.call(keys.norole!, "translator_translateInBulk", {
      collection_slug: "pages",
      collection_ids: [pageIds[0]],
      source_lng: "en",
      target_lng: ["de"],
    });
    expect(result.isError).toBe(true);
    expect(json(result)).toEqual({ error: "Forbidden" });
  });

  it("refuses a collection the plugin does not manage", async () => {
    const result = await mcp.call(keys.editor!, "translator_getCollectionStatus", {
      collection_slug: "users",
    });
    expect(result.isError).toBe(true);
  });

  it("hides the tools from a key that has them switched off", async () => {
    const names = await mcp.toolNames(keys.off!);
    expect(names).not.toContain("translator_runJob");
    expect(names).not.toContain("getSkill");
  });
});
