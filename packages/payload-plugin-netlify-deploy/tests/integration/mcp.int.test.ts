import { createLocalReq, type PayloadRequest, type TypedUser } from "payload";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { boot, type Booted, createUser, mcpOptions } from "../support/fixture";
import { FakeLogSocket, fakeNetlify, LIVE_DEPLOY, PREVIEW_DEPLOY } from "../support/netlify";

vi.mock("node:dns/promises", () => ({
  lookup: async () => [{ address: "93.184.215.14", family: 4 }],
}));

const REFUSALS: [tool: string, args: Record<string, unknown>][] = [
  ["getStatus", {}],
  ["getBuildLog", { deployId: PREVIEW_DEPLOY }],
  ["startBuild", {}],
  ["publishDeploy", { deployId: PREVIEW_DEPLOY }],
  ["discardDeploy", { deployId: PREVIEW_DEPLOY }],
];

const netlify = fakeNetlify();
let booted: Booted;
let users: Record<"admin" | "editor" | "viewer", object>;

const viaMcp = (user: object) =>
  createLocalReq(
    { user: { ...user, collection: "users", _strategy: "mcp-api-key" } as unknown as TypedUser },
    booted.payload
  );

const call = async (name: string, user: object, args: Record<string, unknown> = {}) => {
  const tool = mcpOptions.mcp?.tools?.find((entry) => entry.name === `netlify-deploy_${name}`);
  const result = await tool!.handler(args, (await viaMcp(user)) as PayloadRequest);
  return { isError: result.isError === true, value: JSON.parse(result.content[0]?.text ?? "null") };
};

beforeAll(async () => {
  vi.stubGlobal("fetch", netlify.fetchStub);
  vi.stubGlobal("WebSocket", FakeLogSocket);
  booted = await boot();
  const { payload } = booted;
  users = {
    admin: await createUser(payload, "users", "admin@test.local", { roles: ["admin"] }),
    editor: await createUser(payload, "users", "editor@test.local", { roles: ["editor"] }),
    viewer: await createUser(payload, "users", "viewer@test.local", { roles: ["viewer"] }),
  };
});

beforeEach(async () => {
  netlify.reset();
  for (const collection of ["netlify-deploy-locks", "netlify-deploy-builds"] as const) {
    await booted.payload.delete({ collection, where: { id: { exists: true } } });
  }
});

afterAll(async () => {
  await booted?.cleanup();
  vi.unstubAllGlobals();
});

describe("netlify-deploy over MCP", () => {
  it("registers the five tools and announces the skill", () => {
    expect(mcpOptions.mcp?.tools?.map((tool) => tool.name).sort()).toEqual([
      "getSkill",
      "netlify-deploy_discardDeploy",
      "netlify-deploy_getBuildLog",
      "netlify-deploy_getStatus",
      "netlify-deploy_publishDeploy",
      "netlify-deploy_startBuild",
    ]);
    expect(mcpOptions.mcp?.serverOptions?.instructions).toContain("- netlify-deploy:");
  });

  it("reads the status and fences text from outside", async () => {
    const { isError, value } = await call("getStatus", users.editor);
    expect(isError).toBe(false);
    expect(value.phase).toBe("ready");
    expect(value.recent[0].id).toBe(PREVIEW_DEPLOY);
    expect(value.untrustedText).toContain("<untrusted>");
  });

  it("reads a capped, fenced build log", async () => {
    const { isError, value } = await call("getBuildLog", users.editor, {
      deployId: PREVIEW_DEPLOY,
    });
    expect(isError).toBe(false);
    expect(value.log).toMatch(/^<untrusted>[\s\S]*<\/untrusted>$/u);
    expect(typeof value.done).toBe("boolean");
  });

  it("starts a build as the user behind the key", async () => {
    netlify.deploys.splice(0, 1);
    const { isError, value } = await call("startBuild", users.editor);
    expect(isError).toBe(false);
    expect(value.deployId).toMatch(/^[0-9a-f]{24}$/u);
    const builds = await booted.payload.find({
      collection: "netlify-deploy-builds" as never,
      overrideAccess: true,
    });
    expect(builds.totalDocs).toBe(1);
  });

  it("publishes and discards for the right users only", async () => {
    expect(await call("publishDeploy", users.editor, { deployId: PREVIEW_DEPLOY })).toEqual({
      isError: true,
      value: { error: "Forbidden" },
    });
    expect((await call("publishDeploy", users.admin, { deployId: PREVIEW_DEPLOY })).isError).toBe(
      false
    );
    expect((await call("discardDeploy", users.editor, { deployId: LIVE_DEPLOY })).value).toEqual({
      error: "A published deploy cannot be discarded",
    });
  });

  it("refuses a user without the MCP grant", async () => {
    expect(await call("getStatus", users.viewer)).toEqual({
      isError: true,
      value: { error: "Forbidden" },
    });
  });

  it("covers every registered tool in the refusal table", () => {
    const registered = (mcpOptions.mcp?.tools ?? [])
      .map((tool) => tool.name)
      .filter((name) => name !== "getSkill")
      .sort();
    expect(REFUSALS.map(([tool]) => `netlify-deploy_${tool}`).sort()).toEqual(registered);
  });

  it.each(REFUSALS)("%s refuses a viewer without its capability", async (tool, args) => {
    expect(await call(tool, users.viewer, args)).toEqual({
      isError: true,
      value: { error: "Forbidden" },
    });
  });

  it("refuses a deploy id that is not a Netlify id", async () => {
    const { isError } = await call("publishDeploy", users.admin, { deployId: "../x" });
    expect(isError).toBe(true);
  });
});
