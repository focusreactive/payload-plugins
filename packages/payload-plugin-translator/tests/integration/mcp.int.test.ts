import { createLocalReq, type PayloadRequest, type TypedUser } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { boot, type Booted, createUser, mcpOptions } from "../support/fixture.js";

const DOCUMENT = {
  collection_slug: "posts",
  collection_id: 1,
  source_lng: "en",
  target_lng: ["de"],
};
const BULK = {
  collection_slug: "posts",
  collection_ids: [1],
  source_lng: "en",
  target_lng: ["de"],
};

const REFUSALS: [tool: string, args: Record<string, unknown>][] = [
  ["translateDocument", DOCUMENT],
  ["getDocumentStatus", { collection_slug: "posts", collection_id: 1 }],
  ["getCollectionStatus", { collection_slug: "posts" }],
  ["getStaleness", { collection_slug: "posts", collection_id: 1 }],
  ["dismissStaleness", { collection_slug: "posts", collection_id: 1, locale: "de" }],
  ["runJob", { job_id: 1 }],
  ["cancelJobs", { job_ids: [1] }],
  ["translateInBulk", BULK],
  ["translateAndPublish", BULK],
  ["cancelCollectionJobs", { collection_slug: "posts" }],
];

let booted: Booted;
let viewer: object;

const call = async (name: string, user: object, args: Record<string, unknown>) => {
  const tool = mcpOptions.mcp?.tools?.find((entry) => entry.name === `translator_${name}`);
  const req = await createLocalReq(
    { user: { ...user, collection: "users", _strategy: "mcp-api-key" } as unknown as TypedUser },
    booted.payload
  );
  const result = await tool!.handler(args, req as PayloadRequest);
  return { isError: result.isError === true, value: JSON.parse(result.content[0]?.text ?? "null") };
};

beforeAll(async () => {
  booted = await boot();
  viewer = await createUser(booted.payload, "viewer@test.local", ["viewer"]);
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("translator over MCP", () => {
  it("covers every registered tool in the refusal table", () => {
    const registered = (mcpOptions.mcp?.tools ?? [])
      .map((tool) => tool.name)
      .filter((name) => name !== "getSkill")
      .sort();
    expect(REFUSALS.map(([tool]) => `translator_${tool}`).sort()).toEqual(registered);
  });

  it.each(REFUSALS)("%s refuses a viewer without the capability", async (tool, args) => {
    expect(await call(tool, viewer, args)).toEqual({
      isError: true,
      value: { error: "Forbidden" },
    });
  });
});
