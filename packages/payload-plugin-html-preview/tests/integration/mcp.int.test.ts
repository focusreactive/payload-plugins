import { createLocalReq, type PayloadRequest, type TypedUser } from "payload";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { boot, type Booted, createUser, mcpOptions, siteUrls } from "../support/fixture";
import { fakeSite } from "../support/site";

const REFUSALS: [tool: string][] = [["getPreviewUrl"], ["getRenderedPage"]];

const site = fakeSite();
let booted: Booted;
let users: Record<"editor" | "guest", object>;
let ownPage: string;
let otherPage: string;

const call = async (name: string, user: object, args: Record<string, unknown>) => {
  const tool = mcpOptions.mcp?.tools?.find((entry) => entry.name === `html-preview_${name}`);
  const req = await createLocalReq(
    { user: { ...user, collection: "users", _strategy: "mcp-api-key" } as unknown as TypedUser },
    booted.payload
  );
  const result = await tool!.handler(args, req as PayloadRequest);
  return { isError: result.isError === true, value: JSON.parse(result.content[0]?.text ?? "null") };
};

beforeAll(async () => {
  vi.stubGlobal("fetch", site.fetchStub);
  booted = await boot();
  const { payload } = booted;
  const editor = await createUser(payload, "users", "editor@test.local", ["editor"]);
  users = { editor, guest: await createUser(payload, "users", "guest@test.local", ["guest"]) };
  const page = (owner: unknown) =>
    payload.create({ collection: "pages", data: { title: "p", owner } as never });
  ownPage = String((await page(editor.id)).id);
  otherPage = String((await page(999)).id);
});

beforeEach(() => {
  site.reset();
  siteUrls.clear();
});

afterAll(async () => {
  await booted?.cleanup();
  vi.unstubAllGlobals();
});

describe("html-preview over MCP", () => {
  it("registers the tools and announces the skill", () => {
    expect(mcpOptions.mcp?.tools?.map((tool) => tool.name).sort()).toEqual([
      "getSkill",
      "html-preview_getPreviewUrl",
      "html-preview_getRenderedPage",
    ]);
    expect(mcpOptions.mcp?.serverOptions?.instructions).toContain("- html-preview:");
  });

  it("covers every registered tool in the refusal table", () => {
    const registered = (mcpOptions.mcp?.tools ?? [])
      .map((tool) => tool.name)
      .filter((name) => name !== "getSkill")
      .sort();
    expect(REFUSALS.map(([tool]) => `html-preview_${tool}`).sort()).toEqual(registered);
  });

  it.each(REFUSALS)("%s refuses a guest without the capability", async (tool) => {
    expect(await call(tool, users.guest, { collection: "pages", id: ownPage })).toEqual({
      isError: true,
      value: { error: "Forbidden" },
    });
  });

  it("returns the preview link of a readable document", async () => {
    const { isError, value } = await call("getPreviewUrl", users.editor, {
      collection: "pages",
      id: ownPage,
    });
    expect(isError).toBe(false);
    expect(value.url).toContain(`/api/html-preview/page/pages/${ownPage}`);
  });

  it("returns the page the site renders, fenced and without scripts", async () => {
    siteUrls.set(ownPage, "http://127.0.0.1:3999/pages/own");
    const { isError, value } = await call("getRenderedPage", users.editor, {
      collection: "pages",
      id: ownPage,
    });
    expect(isError).toBe(false);
    expect(value.status).toBe(200);
    expect(value.html).toMatch(/^<untrusted>[\s\S]*Saved page[\s\S]*<\/untrusted>$/u);
    expect(value.html).not.toContain("<script");
  });

  it("refuses a document the user cannot read, before the site is asked", async () => {
    expect(
      await call("getRenderedPage", users.editor, { collection: "pages", id: otherPage })
    ).toEqual({ isError: true, value: { error: "Not found" } });
    expect(site.calls).toEqual([]);
  });

  it("refuses a user without the capability and a collection the plugin does not manage", async () => {
    expect(await call("getPreviewUrl", users.guest, { collection: "pages", id: ownPage })).toEqual({
      isError: true,
      value: { error: "Forbidden" },
    });
    expect(
      (await call("getPreviewUrl", users.editor, { collection: "users", id: ownPage })).isError
    ).toBe(true);
  });
});
